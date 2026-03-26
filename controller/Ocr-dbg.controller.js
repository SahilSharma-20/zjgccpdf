sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast"
], function (Controller, MessageToast) {
    "use strict";

    return Controller.extend("jpf.zjindalpdf.controller.Ocr", {

        file: null,
        output: "pdf",

        onInit: function () {
            this.oRouter = sap.ui.core.UIComponent.getRouterFor(this);
            this.oRouter
                .getRoute("ocr")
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
                if (!this.file) return;

                this.byId("uploadSection").setVisible(false);
                this.byId("mainSection").setVisible(true);
                this.byId("fileName").setText(this.file.name);

                await this._renderPreview();
            };

            input.click();
        },

        _renderPreview: async function () {
            const pdf = await pdfjsLib.getDocument(await this.file.arrayBuffer()).promise;
            const page = await pdf.getPage(1);
            const viewport = page.getViewport({ scale: 1.5 });

            const canvas = document.createElement("canvas");
            canvas.height = viewport.height;
            canvas.width = viewport.width;

            await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;

            const container = this.byId("canvasContainer").getDomRef();
            container.innerHTML = "";
            container.appendChild(canvas);
        },

        onSelectOutput: function (oEvent) {
            const output = oEvent.getSource().data("output");
            this.output = output;

            this.byId("tickPdf").setVisible(output === "pdf");
            this.byId("tickTxt").setVisible(output === "txt");

            const pdfDom = this.byId("optPdf").getDomRef();
            const txtDom = this.byId("optTxt").getDomRef();

            if (pdfDom && txtDom) {
                if (output === "pdf") {
                    pdfDom.classList.add("optionSelected");
                    txtDom.classList.remove("optionSelected");
                } else {
                    txtDom.classList.add("optionSelected");
                    pdfDom.classList.remove("optionSelected");
                }
            }
        },

        onConvert: async function () {
            if (!this.file) {
                MessageToast.show("Please select a PDF file first.");
                return;
            }

            this.byId("loaderBox").setVisible(true);

            try {
                const pdf = await pdfjsLib.getDocument(await this.file.arrayBuffer()).promise;
                const totalPages = pdf.numPages;
                let fullText = "";

                for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
                    // Update progress text
                    const progressDom = this.byId("ocrProgressText").getDomRef();
                    if (progressDom) {
                        progressDom.textContent =
                            "Running OCR on page " + pageNum + " of " + totalPages + "...";
                    }

                    // Render page to canvas for Tesseract
                    const page = await pdf.getPage(pageNum);
                    const viewport = page.getViewport({ scale: 2.5 }); // high res for better OCR

                    const canvas = document.createElement("canvas");
                    canvas.width = viewport.width;
                    canvas.height = viewport.height;

                    const ctx = canvas.getContext("2d");
                    ctx.fillStyle = "#ffffff";
                    ctx.fillRect(0, 0, canvas.width, canvas.height);

                    await page.render({ canvasContext: ctx, viewport }).promise;

                    const { data } = await Tesseract.recognize(canvas, "eng");
                    fullText += data.text + "\n\n";
                }

                const baseName = this.file.name.replace(/\.pdf$/i, "");

                if (this.output === "txt") {
                    // Plain text download
                    const blob = new Blob([fullText], { type: "text/plain" });
                    const a = document.createElement("a");
                    a.href = URL.createObjectURL(blob);
                    a.download = baseName + "_ocr.txt";
                    a.click();
                    MessageToast.show("Text file downloaded!");

                } else {
                    // Searchable PDF using jsPDF
                    const { jsPDF } = window.jspdf;
                    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

                    const pageW = doc.internal.pageSize.getWidth();
                    const pageH = doc.internal.pageSize.getHeight();
                    const marginX = 15;
                    const marginY = 15;
                    const lineH = 6;
                    let curY = marginY;

                    doc.setFontSize(11);
                    doc.setFont(undefined, "normal");

                    const paragraphs = fullText.split(/\n+/);

                    paragraphs.forEach((para) => {
                        if (!para.trim()) {
                            curY += lineH * 0.5;
                            return;
                        }

                        const lines = doc.splitTextToSize(para.trim(), pageW - marginX * 2);
                        lines.forEach((line) => {
                            if (curY + lineH > pageH - marginY) {
                                doc.addPage();
                                curY = marginY;
                            }
                            doc.text(line, marginX, curY);
                            curY += lineH;
                        });
                    });

                    doc.save(baseName + "_ocr.pdf");
                    MessageToast.show("Searchable PDF downloaded!");
                }

            } catch (err) {
                console.error("OCR error:", err);
                MessageToast.show("OCR failed. Please try again.");
            }

            this.byId("loaderBox").setVisible(false);
            this._reset();
        },

        _reset: function () {
            this.file = null;
            this.output = "pdf";
            this.byId("uploadSection").setVisible(true);
            this.byId("mainSection").setVisible(false);
            this.byId("loaderBox").setVisible(false);
            this.byId("tickPdf").setVisible(true);
            this.byId("tickTxt").setVisible(false);

            setTimeout(() => {
                const pdfDom = this.byId("optPdf") && this.byId("optPdf").getDomRef();
                const txtDom = this.byId("optTxt") && this.byId("optTxt").getDomRef();
                if (pdfDom) pdfDom.classList.add("optionSelected");
                if (txtDom) txtDom.classList.remove("optionSelected");
            }, 100);
        }
    });
});