sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast"
], function (Controller, MessageToast) {
    "use strict";

    return Controller.extend("jpf.zjindalpdf.controller.Compress", {

        file: null,
        level: "recommended",  // default

        onInit: function () {
            this.oRouter = sap.ui.core.UIComponent.getRouterFor(this);
            this.oRouter
                .getRoute("compress")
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
                this.byId("fileSizeText").setText(
                    "Original size: " + this._formatSize(this.file.size)
                );

                await this._renderPreview(this.file);
            };

            input.click();
        },

        // ── PREVIEW ──
        _renderPreview: async function (file) {
            const pdf = await pdfjsLib.getDocument(await file.arrayBuffer()).promise;
            const page = await pdf.getPage(1);
            const viewport = page.getViewport({ scale: 1.5 });

            const canvas = document.createElement("canvas");
            canvas.width = viewport.width;
            canvas.height = viewport.height;

            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            await page.render({ canvasContext: ctx, viewport }).promise;

            const container = this.byId("canvasContainer").getDomRef();
            container.innerHTML = "";
            container.appendChild(canvas);
        },

        // ── SELECT LEVEL ──
        onSelectLevel: function (oEvent) {
            const level = oEvent.getSource().data("level");
            this.level = level;

            // Update ticks
            this.byId("tickExtreme").setVisible(level === "extreme");
            this.byId("tickRecommended").setVisible(level === "recommended");
            this.byId("tickLess").setVisible(level === "less");

            // Update highlight
            ["optExtreme", "optRecommended", "optLess"].forEach((id) => {
                const dom = this.byId(id).getDomRef();
                if (dom) dom.classList.remove("optionSelected");
            });

            const selectedId =
                level === "extreme" ? "optExtreme" :
                level === "recommended" ? "optRecommended" : "optLess";

            const selectedDom = this.byId(selectedId).getDomRef();
            if (selectedDom) selectedDom.classList.add("optionSelected");
        },

        // ── COMPRESS ──
        onCompress: async function () {
            if (!this.file) {
                MessageToast.show("Please select a PDF file first.");
                return;
            }

            this.byId("loaderBox").setVisible(true);

            try {
                const { PDFDocument } = PDFLib;
                const arrayBuffer = await this.file.arrayBuffer();
                const srcPdf = await pdfjsLib.getDocument(arrayBuffer).promise;

                // Image quality per level
                // extreme = 0.3, recommended = 0.65, less = 0.88
                const qualityMap = {
                    extreme: 0.30,
                    recommended: 0.65,
                    less: 0.88
                };

                // Scale per level (lower = smaller images = smaller file)
                const scaleMap = {
                    extreme: 0.8,
                    recommended: 1.2,
                    less: 1.8
                };

                const quality = qualityMap[this.level];
                const scale   = scaleMap[this.level];

                const newPdf = await PDFDocument.create();

                for (let pageNum = 1; pageNum <= srcPdf.numPages; pageNum++) {
                    // Update loader text
                    const loaderDom = this.byId("loaderBox").getDomRef();
                    if (loaderDom) {
                        const texts = loaderDom.querySelectorAll(".sapMText");
                        if (texts[0]) {
                            texts[0].textContent =
                                "Compressing page " + pageNum + " of " + srcPdf.numPages + "...";
                        }
                    }

                    const page = await srcPdf.getPage(pageNum);
                    const viewport = page.getViewport({ scale });

                    // Render page to canvas
                    const canvas = document.createElement("canvas");
                    canvas.width  = viewport.width;
                    canvas.height = viewport.height;

                    const ctx = canvas.getContext("2d");
                    ctx.fillStyle = "#ffffff";
                    ctx.fillRect(0, 0, canvas.width, canvas.height);

                    await page.render({ canvasContext: ctx, viewport }).promise;

                    // Convert canvas to JPEG blob
                    const jpegDataUrl = canvas.toDataURL("image/jpeg", quality);
                    const base64Data  = jpegDataUrl.split(",")[1];
                    const imageBytes  = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));

                    // Embed JPEG into new PDF page
                    const jpgImage = await newPdf.embedJpg(imageBytes);
                    const { width, height } = jpgImage.scale(1);

                    const newPage = newPdf.addPage([width, height]);
                    newPage.drawImage(jpgImage, {
                        x: 0,
                        y: 0,
                        width,
                        height
                    });
                }

                const compressedBytes = await newPdf.save();
                const compressedBlob  = new Blob([compressedBytes], { type: "application/pdf" });

                // Show size reduction info
                const originalSize   = this.file.size;
                const compressedSize = compressedBlob.size;
                const reduction      = (((originalSize - compressedSize) / originalSize) * 100).toFixed(1);

                // Download
                const baseName = this.file.name.replace(/\.pdf$/i, "");
                const a = document.createElement("a");
                a.href = URL.createObjectURL(compressedBlob);
                a.download = baseName + "_compressed.pdf";
                a.click();

                MessageToast.show(
                    "Compressed! " +
                    this._formatSize(originalSize) + " → " +
                    this._formatSize(compressedSize) +
                    " (" + reduction + "% smaller)"
                );

            } catch (err) {
                console.error("Compress error:", err);
                MessageToast.show("Compression failed. Please try again.");
            }

            this.byId("loaderBox").setVisible(false);
            this._reset();
        },

        // ── HELPERS ──
        _formatSize: function (bytes) {
            if (bytes < 1024)        return bytes + " B";
            if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
            return (bytes / (1024 * 1024)).toFixed(2) + " MB";
        },

        // ── RESET ──
        _reset: function () {
            this.file  = null;
            this.level = "recommended";

            this.byId("uploadSection").setVisible(true);
            this.byId("mainSection").setVisible(false);
            this.byId("loaderBox").setVisible(false);
            this.byId("fileSizeText").setText("");

            this.byId("tickExtreme").setVisible(false);
            this.byId("tickRecommended").setVisible(true);
            this.byId("tickLess").setVisible(false);

            setTimeout(() => {
                const extremeDom     = this.byId("optExtreme") && this.byId("optExtreme").getDomRef();
                const recommendedDom = this.byId("optRecommended") && this.byId("optRecommended").getDomRef();
                const lessDom        = this.byId("optLess") && this.byId("optLess").getDomRef();

                if (extremeDom)     extremeDom.classList.remove("optionSelected");
                if (recommendedDom) recommendedDom.classList.add("optionSelected");
                if (lessDom)        lessDom.classList.remove("optionSelected");
            }, 100);
        }
    });
});