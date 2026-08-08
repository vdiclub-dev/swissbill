/**
 * Shared Swiss QR-bill (SPC) helpers used by Brimot and Colixo invoices.
 * Pure functions — safe to unit-test in Node without a browser/QR library.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoSwissQrBill = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var SPC_VERSION = "0200";

  function splitStreetAndBuilding(address) {
    var value = String(address || "").trim();
    if (!value) return { street: "", building: "" };
    var m = value.match(/^(.*?)(?:\s+)(\d[\dA-Za-z\-\/]*)$/);
    if (!m) return { street: value.slice(0, 70), building: "" };
    return {
      street: m[1].trim().slice(0, 70),
      building: m[2].trim().slice(0, 16)
    };
  }

  /**
   * Build a 27-digit QRR reference with recursive Mod10 check digit.
   * Non-digit invoice numbers are stripped; all-zero seeds get a trailing 1
   * so banks reject empty references.
   */
  function buildQRRef(numero) {
    var seed = String(numero || "")
      .replace(/\D/g, "")
      .slice(-26)
      .padStart(26, "0");
    var digits = /[1-9]/.test(seed) ? seed : seed.slice(0, 25) + "1";
    var table = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5];
    var carry = 0;
    for (var i = 0; i < digits.length; i++) {
      carry = table[(carry + parseInt(digits.charAt(i), 10)) % 10];
    }
    var check = (10 - carry) % 10;
    return digits + String(check);
  }

  function cleanIban(iban) {
    return String(iban || "").replace(/\s/g, "");
  }

  function formatAmount(amount) {
    return Number(amount != null ? amount : 0).toFixed(2);
  }

  /**
   * Build the SPC line array (joined with \\n for QRCode.toDataURL).
   * When debtor name/NPA/city are incomplete, debtor fields are left blank
   * (Brimot invoice behaviour). Set requireDebtor=false (default) for that.
   */
  function buildSwissQrLines(options) {
    var opts = options || {};
    var creditor = opts.creditor || {};
    var debtor = opts.debtor || {};
    var creditorAddr =
      creditor.street != null || creditor.building != null
        ? {
            street: String(creditor.street || "").slice(0, 70),
            building: String(creditor.building || "").slice(0, 16)
          }
        : splitStreetAndBuilding(creditor.address || creditor.adresse || "");
    var debtorAddr =
      debtor.street != null || debtor.building != null
        ? {
            street: String(debtor.street || "").slice(0, 70),
            building: String(debtor.building || "").slice(0, 16)
          }
        : splitStreetAndBuilding(debtor.address || debtor.adresse || "");

    var debNom = String(debtor.name || debtor.nom || "").slice(0, 70);
    var debL2 = String(debtor.addressLine2 || debtor.adresse_ligne2 || "").trim();
    var debRue = [debtorAddr.street || debtor.address || debtor.adresse || "", debL2]
      .filter(Boolean)
      .join(" ")
      .trim()
      .slice(0, 70);
    var debNo = String(debtorAddr.building || "").slice(0, 16);
    var debNpa = String(debtor.npa || debtor.postalCode || "").slice(0, 16);
    var debVille = String(debtor.ville || debtor.town || "").slice(0, 35);
    var debPays = String(debtor.pays || debtor.country || "CH")
      .slice(0, 2)
      .toUpperCase();
    var hasAddr = !!(debNom && debNpa && debVille);
    if (opts.requireDebtor === true) hasAddr = true;

    var amount = formatAmount(opts.amount);
    var currency = String(opts.currency || "CHF").toUpperCase();
    var message = String(opts.message || opts.msg || "")
      .trim()
      .slice(0, 140);
    var reference = opts.reference || buildQRRef(opts.refSeed || opts.numero || "");
    var version = String(opts.version || SPC_VERSION);
    var iban = cleanIban(opts.iban);

    var creditorStreet = String(
      creditorAddr.street || creditor.address || creditor.adresse || ""
    ).slice(0, 70);
    var creditorBuilding = String(creditorAddr.building || "").slice(0, 16);

    return [
      "SPC",
      version,
      "1",
      iban,
      "S",
      String(creditor.name || creditor.nom || "").slice(0, 70),
      creditorStreet,
      creditorBuilding,
      String(creditor.npa || creditor.postalCode || "").slice(0, 16),
      String(creditor.ville || creditor.town || "").slice(0, 35),
      String(creditor.pays || creditor.country || "CH")
        .slice(0, 2)
        .toUpperCase(),
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      amount,
      currency,
      hasAddr ? "S" : "",
      hasAddr ? debNom : "",
      hasAddr ? debRue : "",
      hasAddr ? debNo : "",
      hasAddr ? debNpa : "",
      hasAddr ? debVille : "",
      hasAddr ? debPays : "",
      "QRR",
      reference,
      message,
      "EPD",
      ""
    ];
  }

  function buildSwissQrPayload(options) {
    return buildSwissQrLines(options).join("\n");
  }

  return {
    SPC_VERSION: SPC_VERSION,
    splitStreetAndBuilding: splitStreetAndBuilding,
    buildQRRef: buildQRRef,
    cleanIban: cleanIban,
    formatAmount: formatAmount,
    buildSwissQrLines: buildSwissQrLines,
    buildSwissQrPayload: buildSwissQrPayload
  };
});
