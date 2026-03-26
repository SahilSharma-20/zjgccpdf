sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast"
], function (Controller, MessageToast) {
    "use strict";

    return Controller.extend("jpf.zjindalpdf.controller.PdfToWord", {
      file: null,
      mode: "normal",

      onInit: function () {
        this.oRouter = sap.ui.core.UIComponent.getRouterFor(this);
        this.oRouter
          .getRoute("pdfToWord")
          .attachPatternMatched(this._onRouteMatched, this);
      },

      _onRouteMatched: function () {
        this._reset();
      },

      onSelectFile: function () {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "application/pdf";

        input.onchange = async (e) => {
          this.file = e.target.files[0];

          this.byId("uploadSection").setVisible(false);
          this.byId("mainSection").setVisible(true);
          this.byId("fileName").setText(this.file.name);

          this._renderPDF(this.file);
        };

        input.click();
      },

      _renderPDF: async function (file) {
        const pdf = await pdfjsLib.getDocument(await file.arrayBuffer()).promise;
        const page = await pdf.getPage(1);

        const viewport = page.getViewport({ scale: 1.5 });

        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");

        canvas.height = viewport.height;
        canvas.width = viewport.width;

        const container = this.byId("canvasContainer").getDomRef();
        container.innerHTML = "";
        container.appendChild(canvas);

        await page.render({ canvasContext: ctx, viewport }).promise;
      },

      // SELECT OCR / NON OCR
      onSelectMode: function (oEvent) {
        const mode = oEvent.getSource().data("mode");
        this.mode = mode;

        this.byId("tickNormal").setVisible(mode === "normal");
        this.byId("tickOCR").setVisible(mode === "ocr");

        // Toggle selected highlight class
        const normalBox = this.byId("optNormal").getDomRef();
        const ocrBox = this.byId("optOCR").getDomRef();

        if (normalBox && ocrBox) {
          if (mode === "normal") {
            normalBox.classList.add("optionSelected");
            ocrBox.classList.remove("optionSelected");
          } else {
            ocrBox.classList.add("optionSelected");
            normalBox.classList.remove("optionSelected");
          }
        }
      },

      // CONVERT
      onConvert: async function () {
    if (!this.file) {
        MessageToast.show("Select file first");
        return;
    }

    this.byId("loaderBox").setVisible(true);

    setTimeout(async () => {
        try {
            let paragraphs = [];

            if (this.mode === "ocr") {
                // OCR path — Tesseract
                const { data } = await Tesseract.recognize(this.file, "eng");
                const lines = data.text.split("\n");

                lines.forEach((line) => {
                    const trimmed = line.trim();
                    paragraphs.push(
                        new docx.Paragraph({
                            children: [new docx.TextRun(trimmed || " ")],
                            spacing: { after: 120 }
                        })
                    );
                });

            } else {
                // NO OCR path — pdf.js text extraction
                const pdf = await pdfjsLib.getDocument(
                    await this.file.arrayBuffer()
                ).promise;

                for (let i = 1; i <= pdf.numPages; i++) {
                    const page = await pdf.getPage(i);
                    const textContent = await page.getTextContent();

                    // Group items into lines by Y position
                    let lastY = null;
                    let lineText = "";

                    textContent.items.forEach((item) => {
                        const y = item.transform ? item.transform[5] : 0;

                        if (lastY !== null && Math.abs(y - lastY) > 5) {
                            // New line detected
                            if (lineText.trim()) {
                                paragraphs.push(
                                    new docx.Paragraph({
                                        children: [new docx.TextRun(lineText.trim())],
                                        spacing: { after: 100 }
                                    })
                                );
                            }
                            lineText = "";
                        }

                        lineText += item.str + " ";
                        lastY = y;
                    });

                    // Push last line of page
                    if (lineText.trim()) {
                        paragraphs.push(
                            new docx.Paragraph({
                                children: [new docx.TextRun(lineText.trim())],
                                spacing: { after: 100 }
                            })
                        );
                    }

                    // Page break between pages (except last)
                    if (i < pdf.numPages) {
                        paragraphs.push(
                            new docx.Paragraph({
                                children: [],
                                pageBreakBefore: true
                            })
                        );
                    }
                }
            }

            // Build the .docx document
            const doc = new docx.Document({
                sections: [{
                    properties: {},
                    children: paragraphs
                }]
            });

            // Generate and download
            const buffer = await docx.Packer.toBlob(doc);
            const fileName = this.file.name.replace(/\.pdf$/i, "") + ".docx";

            const a = document.createElement("a");
            a.href = URL.createObjectURL(buffer);
            a.download = fileName;
            a.click();

            MessageToast.show("Downloaded: " + fileName);

        } catch (err) {
            console.error("Conversion error:", err);
            MessageToast.show("Conversion failed. Please try again.");
        }

        this.byId("loaderBox").setVisible(false);
        this._reset();

    }, 500);
},

      // RESET STATE
      _reset: function () {
        this.file = null;
        this.mode = "normal";

        this.byId("uploadSection").setVisible(true);
        this.byId("mainSection").setVisible(false);
        this.byId("loaderBox").setVisible(false);

        this.byId("tickNormal").setVisible(true);
        this.byId("tickOCR").setVisible(false);

        // Reset selected class
        setTimeout(() => {
          const normalBox = this.byId("optNormal") && this.byId("optNormal").getDomRef();
          const ocrBox = this.byId("optOCR") && this.byId("optOCR").getDomRef();
          if (normalBox) normalBox.classList.add("optionSelected");
          if (ocrBox) ocrBox.classList.remove("optionSelected");
        }, 100);
      },
    });
});