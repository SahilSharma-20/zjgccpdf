sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast"
], function (Controller, MessageToast) {
    "use strict";

    return Controller.extend("jpf.zjindalpdf.controller.JpgToPdf", {

        files: [],
        pageSize: "a4",

        onInit: function () {
            this.oRouter = sap.ui.core.UIComponent.getRouterFor(this);
            this.oRouter
                .getRoute("jpgToPdf")
                .attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            this._reset();
        },

        onSelectFiles: function () {
            const input = document.createElement("input");
            input.type = "file";
            input.accept = "image/jpeg,image/png,image/jpg";
            input.multiple = true;

            input.onchange = (e) => {
                this.files = Array.from(e.target.files).slice(0, 20);
                if (this.files.length === 0) return;

                this.byId("uploadSection").setVisible(false);
                this.byId("mainSection").setVisible(true);
                this.byId("fileName").setText(this.files[0].name);
                this.byId("pageCount").setText(
                    this.files.length === 1
                        ? "1 image selected"
                        : this.files.length + " images selected"
                );

                this._showImagePreview(this.files[0]);
            };

            input.click();
        },

        _showImagePreview: function (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = document.createElement("img");
                img.src = e.target.result;
                img.style.cssText = "max-width:100%;border-radius:10px;box-shadow:0 4px 20px rgba(0,0,0,0.1);";

                const container = this.byId("canvasContainer").getDomRef();
                container.innerHTML = "";
                container.appendChild(img);
            };
            reader.readAsDataURL(file);
        },

        onSelectPageSize: function (oEvent) {
            const size = oEvent.getSource().data("size");
            this.pageSize = size;

            this.byId("tickA4").setVisible(size === "a4");
            this.byId("tickOriginal").setVisible(size === "original");

            const a4Dom = this.byId("optA4").getDomRef();
            const origDom = this.byId("optOriginal").getDomRef();

            if (a4Dom && origDom) {
                if (size === "a4") {
                    a4Dom.classList.add("optionSelected");
                    origDom.classList.remove("optionSelected");
                } else {
                    origDom.classList.add("optionSelected");
                    a4Dom.classList.remove("optionSelected");
                }
            }
        },

        onConvert: async function () {
            if (this.files.length === 0) {
                MessageToast.show("Please select image files first.");
                return;
            }

            this.byId("loaderBox").setVisible(true);

            try {
                const { jsPDF } = window.jspdf;

                // A4 dimensions in mm
                const A4_W = 210;
                const A4_H = 297;

                let doc = null;

                for (let i = 0; i < this.files.length; i++) {
                    const dataUrl = await this._fileToDataUrl(this.files[i]);
                    const dims = await this._getImageDimensions(dataUrl);

                    let pageW, pageH, imgX, imgY, imgW, imgH;

                    if (this.pageSize === "a4") {
                        pageW = A4_W;
                        pageH = A4_H;
                        // Fit image inside A4 with margins
                        const maxW = A4_W - 10;
                        const maxH = A4_H - 10;
                        const ratio = Math.min(maxW / dims.w, maxH / dims.h);
                        imgW = dims.w * ratio;
                        imgH = dims.h * ratio;
                        imgX = (A4_W - imgW) / 2;
                        imgY = (A4_H - imgH) / 2;
                    } else {
                        // Original: convert px to mm (96 DPI → mm)
                        pageW = dims.w * 0.2646;
                        pageH = dims.h * 0.2646;
                        imgX = 0;
                        imgY = 0;
                        imgW = pageW;
                        imgH = pageH;
                    }

                    const orientation = pageW > pageH ? "landscape" : "portrait";
                    const format = this.pageSize === "a4" ? "a4" : [pageW, pageH];

                    if (i === 0) {
                        doc = new jsPDF({ orientation, format, unit: "mm" });
                    } else {
                        doc.addPage(format, orientation);
                    }

                    const ext = this.files[i].type === "image/png" ? "PNG" : "JPEG";
                    doc.addImage(dataUrl, ext, imgX, imgY, imgW, imgH);
                }

                const baseName = this.files[0].name.replace(/\.[^.]+$/, "");
                doc.save(baseName + ".pdf");

                MessageToast.show("PDF downloaded!");

            } catch (err) {
                console.error("JpgToPdf error:", err);
                MessageToast.show("Conversion failed. Please try again.");
            }

            this.byId("loaderBox").setVisible(false);
            this._reset();
        },

        _fileToDataUrl: function (file) {
            return new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = (e) => resolve(e.target.result);
                reader.readAsDataURL(file);
            });
        },

        _getImageDimensions: function (dataUrl) {
            return new Promise((resolve) => {
                const img = new Image();
                img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
                img.src = dataUrl;
            });
        },

        _reset: function () {
            this.files = [];
            this.pageSize = "a4";
            this.byId("uploadSection").setVisible(true);
            this.byId("mainSection").setVisible(false);
            this.byId("loaderBox").setVisible(false);
            this.byId("pageCount").setText("");
            this.byId("tickA4").setVisible(true);
            this.byId("tickOriginal").setVisible(false);

            setTimeout(() => {
                const a4Dom = this.byId("optA4") && this.byId("optA4").getDomRef();
                const origDom = this.byId("optOriginal") && this.byId("optOriginal").getDomRef();
                if (a4Dom) a4Dom.classList.add("optionSelected");
                if (origDom) origDom.classList.remove("optionSelected");
            }, 100);
        }
    });
});