sap.ui.define([
    "sap/ui/core/mvc/Controller"
], function (Controller) {
    "use strict";

    return Controller.extend("jpf.zjindalpdf.controller.Home", {
      onInit: function () {
        this.oRouter = this.getOwnerComponent().getRouter();
      },

      // 🔁 NAVIGATION HANDLERS

      onMergePress: function () {
        this.oRouter.navTo("merge");
      },

      onCompressPress: function () {
        this.oRouter.navTo("compress");
      },

      onPdfToWord: function () {
        this.oRouter.navTo("pdfToWord");
      },

      onWordToPdf: function () {
        this.oRouter.navTo("wordToPdf");
      },

      onPdfToExcel: function () {
        this.oRouter.navTo("pdfToExcel");
      },

      onExcelToPdf: function () {
        this.oRouter.navTo("excelToPdf");
      },

      onPdfToJpg: function () {
        this.oRouter.navTo("pdfToJpg");
      },

      onJpgToPdf: function () {
        this.oRouter.navTo("jpgToPdf");
      },

      onOCR: function () {
        this.oRouter.navTo("ocr");
      },
      onremoveBg: function () {
        this.getOwnerComponent().getRouter().navTo("removeBg");
      }
    });
});