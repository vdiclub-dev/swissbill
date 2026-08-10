/**
 * CSV error report helpers for Excel/CSV import flows.
 * Dual-export for browser pages and Node unit tests.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoCsvErrorReport = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function csvCell(value) {
    var text = value == null ? "" : String(value);
    if (/[",;\n\r]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
    return text;
  }

  function generateErrorCsv(errors) {
    var rows = [["ligne", "reference", "champ", "message", "valeur"]];
    (errors || []).forEach(function (err) {
      err = err || {};
      rows.push([
        err.rowNumber || "",
        err.reference || "",
        err.field || "",
        err.message || "",
        err.value == null ? "" : err.value
      ]);
    });
    return rows.map(function (row) { return row.map(csvCell).join(";"); }).join("\n");
  }

  function downloadErrorCsv(errors, fileName) {
    var csv = "\ufeff" + generateErrorCsv(errors);
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fileName || "rapport-erreurs-import-colixo.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  return {
    csvCell: csvCell,
    generateErrorCsv: generateErrorCsv,
    downloadErrorCsv: downloadErrorCsv
  };
});
