sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast"
], function (Controller, MessageToast) {
    "use strict";

    return Controller.extend("jpf.zjindalpdf.controller.PdfToJpg", {

        file: null,
        quality: "high",   // default: high quality
        pdfDoc: null,

        onInit: function () {
            this.oRouter = sap.ui.core.UIComponent.getRouterFor(this);
            this.oRouter
                .getRoute("pdfToJpg")
                .attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            this._reset();
        },

        // ── FILE SELECT ──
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

                await this._loadAndPreview(this.file);
            };

            input.click();
        },

        // ── LOAD PDF & SHOW FIRST PAGE PREVIEW ──
        _loadAndPreview: async function (file) {
            const arrayBuffer = await file.arrayBuffer();
            this.pdfDoc = await pdfjsLib.getDocument(arrayBuffer).promise;

            const totalPages = this.pdfDoc.numPages;
            this.byId("pageCount").setText(
                totalPages === 1
                    ? "1 page — will download as JPG"
                    : totalPages + " pages — will download as ZIP"
            );

            // Render first page as preview
            const page = await this.pdfDoc.getPage(1);
            const scale = 1.5;
            const viewport = page.getViewport({ scale });

            const canvas = document.createElement("canvas");
            canvas.height = viewport.height;
            canvas.width = viewport.width;

            await page.render({
                canvasContext: canvas.getContext("2d"),
                viewport
            }).promise;

            const container = this.byId("canvasContainer").getDomRef();
            container.innerHTML = "";
            container.appendChild(canvas);
        },

        // ── SELECT QUALITY ──
        onSelectQuality: function (oEvent) {
            const selected = oEvent.getSource().data("quality");
            this.quality = selected;

            // Tick visibility
            this.byId("tickGood").setVisible(selected === "good");
            this.byId("tickHigh").setVisible(selected === "high");

            // Highlight border
            const goodDom = this.byId("optGood").getDomRef();
            const highDom = this.byId("optHigh").getDomRef();

            if (goodDom && highDom) {
                if (selected === "good") {
                    goodDom.classList.add("optionSelected");
                    highDom.classList.remove("optionSelected");
                } else {
                    highDom.classList.add("optionSelected");
                    goodDom.classList.remove("optionSelected");
                }
            }
        },

        // ── CONVERT ──
        onConvert: async function () {
            if (!this.file || !this.pdfDoc) {
                MessageToast.show("Please select a PDF file first.");
                return;
            }

            this.byId("loaderBox").setVisible(true);
            this.byId("convertBtn") && this.byId("convertBtn") ;

            // Scale: good = 2.0 (150 DPI equiv), high = 3.5 (264 DPI equiv)
            const scale = this.quality === "high" ? 3.5 : 2.0;

            try {
                const totalPages = this.pdfDoc.numPages;
                const baseName = this.file.name.replace(/\.pdf$/i, "");

                if (totalPages === 1) {
                    // ── SINGLE PAGE → direct JPG download ──
                    const jpgBlob = await this._renderPageToBlob(1, scale);
                    const a = document.createElement("a");
                    a.href = URL.createObjectURL(jpgBlob);
                    a.download = baseName + ".jpg";
                    a.click();
                    MessageToast.show("Downloaded: " + baseName + ".jpg");

                } else {
                    // ── MULTI PAGE → ZIP with all JPGs ──
                    const zip = new JSZip();
                    const folder = zip.folder(baseName);

                    for (let i = 1; i <= totalPages; i++) {
                        // Update loader text
                        const loaderTextCtrl = this.byId("loaderBox").getItems
                            ? null
                            : null;
                        const loaderDom = this.byId("loaderBox").getDomRef();
                        if (loaderDom) {
                            const texts = loaderDom.querySelectorAll(".sapMText");
                            if (texts[0]) {
                                texts[0].textContent =
                                    "Converting page " + i + " of " + totalPages + "...";
                            }
                        }

                        const blob = await this._renderPageToBlob(i, scale);
                        const arrayBuf = await blob.arrayBuffer();
                        const padded = String(i).padStart(
                            String(totalPages).length,
                            "0"
                        );
                        folder.file(baseName + "_page_" + padded + ".jpg", arrayBuf);
                    }

                    const zipBlob = await zip.generateAsync({ type: "blob" });
                    const a = document.createElement("a");
                    a.href = URL.createObjectURL(zipBlob);
                    a.download = baseName + "_pages.zip";
                    a.click();
                    MessageToast.show(
                        "Downloaded ZIP with " + totalPages + " JPG images."
                    );
                }

            } catch (err) {
                console.error("PDF to JPG error:", err);
                MessageToast.show("Conversion failed. Please try again.");
            }

            this.byId("loaderBox").setVisible(false);
            this._reset();
        },

        // ── RENDER ONE PAGE → BLOB ──
        _renderPageToBlob: async function (pageNum, scale) {
            const page = await this.pdfDoc.getPage(pageNum);
            const viewport = page.getViewport({ scale });

            const canvas = document.createElement("canvas");
            canvas.width = viewport.width;
            canvas.height = viewport.height;

            const ctx = canvas.getContext("2d");

            // White background (PDFs can be transparent)
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            await page.render({
                canvasContext: ctx,
                viewport
            }).promise;

            return new Promise((resolve) => {
                // 0.97 = near-lossless quality for JPG
                canvas.toBlob(resolve, "image/jpeg", 0.97);
            });
        },

        // ── RESET ──
        _reset: function () {
            this.file = null;
            this.quality = "high";
            this.pdfDoc = null;

            this.byId("uploadSection").setVisible(true);
            this.byId("mainSection").setVisible(false);
            this.byId("loaderBox").setVisible(false);
            this.byId("pageCount").setText("");

            this.byId("tickGood").setVisible(false);
            this.byId("tickHigh").setVisible(true);

            setTimeout(() => {
                const goodDom = this.byId("optGood") && this.byId("optGood").getDomRef();
                const highDom = this.byId("optHigh") && this.byId("optHigh").getDomRef();
                if (goodDom) goodDom.classList.remove("optionSelected");
                if (highDom) highDom.classList.add("optionSelected");
            }, 100);
        }
    });
});