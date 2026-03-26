sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast"
], function (Controller, MessageToast) {
    "use strict";

    return Controller.extend("jpf.zjindalpdf.controller.removeBg", {

        file: null,
        resultBlob: null,
        mode: "auto",

        onInit: function () {
            this.oRouter = sap.ui.core.UIComponent.getRouterFor(this);
            this.oRouter
                .getRoute("removeBg")
                .attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            this._reset();
        },

        onAfterRendering: function () {
            const optAuto = this.byId("optAuto") && this.byId("optAuto").getDomRef();
            const optFg   = this.byId("optForeground") && this.byId("optForeground").getDomRef();

            if (optAuto) {
                optAuto.style.cursor = "pointer";
                optAuto.onclick = () => this._selectMode("auto");
            }
            if (optFg) {
                optFg.style.cursor = "pointer";
                optFg.onclick = () => this._selectMode("foreground");
            }
        },

        _selectMode: function (mode) {
            this.mode = mode;

            this.byId("tickAuto").setVisible(mode === "auto");
            this.byId("tickForeground").setVisible(mode === "foreground");

            const autoDom = this.byId("optAuto").getDomRef();
            const fgDom   = this.byId("optForeground").getDomRef();

            if (autoDom && fgDom) {
                if (mode === "auto") {
                    autoDom.classList.add("optionSelected");
                    fgDom.classList.remove("optionSelected");
                } else {
                    fgDom.classList.add("optionSelected");
                    autoDom.classList.remove("optionSelected");
                }
            }

            if (this.resultBlob) {
                this.resultBlob = null;
                this.byId("downloadBtn").setVisible(false);
                this.byId("statusText").setText("Mode changed — click Remove Background again.");
                this._activateTab("original");
            }
        },

        // ── FILE SELECT ──
        onSelectFile: function () {
            const input = document.createElement("input");
            input.type = "file";
            input.accept = "image/jpeg,image/png,image/jpg,image/webp";

            input.onchange = (e) => {
                this.file = e.target.files[0];
                if (!this.file) return;

                this.resultBlob = null;
                this.byId("uploadSection").setVisible(false);
                this.byId("mainSection").setVisible(true);
                this.byId("fileName").setText(this.file.name);
                this.byId("downloadBtn").setVisible(false);
                this.byId("statusText").setText("");

                this._activateTab("original");

                const reader = new FileReader();
                reader.onload = (ev) => {
                    const img = document.createElement("img");
                    img.src = ev.target.result;
                    img.className = "removeBgImg";

                    const container = this.byId("originalImgContainer").getDomRef();
                    if (container) {
                        container.innerHTML = "";
                        container.appendChild(img);
                    }
                };
                reader.readAsDataURL(this.file);
            };

            input.click();
        },

        // ── REMOVE BACKGROUND ──
        onRemoveBg: async function () {
            if (!this.file) {
                MessageToast.show("Please select an image first.");
                return;
            }

            this.byId("loaderBox").setVisible(true);
            this.byId("removeBgBtn").setEnabled(false);
            this.byId("downloadBtn").setVisible(false);
            this.byId("statusText").setText("");

            try {
                this._setLoaderText("Loading AI model... (first run may take ~15s)");

                // ✅ FIXED LIB
                const lib = window.backgroundRemoval;

                if (!lib || typeof lib.removeBackground !== "function") {
                    throw new Error("Background removal library not loaded.");
                }

                const config = {
                    debug: false,
                    progress: (key, current, total) => {
                        if (total > 0) {
                            const pct = Math.round((current / total) * 100);
                            this._setLoaderText("Processing... " + pct + "%");
                        }
                    },
                    model: "medium",
                    output: {
                        format: "image/png",
                        quality: 1.0
                    }
                };

                const resultBlob = await lib.removeBackground(this.file, config);
                this.resultBlob  = resultBlob;

                const resultUrl = URL.createObjectURL(resultBlob);
                const resultImg = document.createElement("img");
                resultImg.src   = resultUrl;
                resultImg.className = "removeBgImg";

                const resultContainer = this.byId("resultImgContainer").getDomRef();
                if (resultContainer) {
                    resultContainer.innerHTML = "";
                    resultContainer.appendChild(resultImg);
                }

                this._activateTab("result");
                this.byId("downloadBtn").setVisible(true);
                this.byId("statusText").setText("✓ Background removed successfully!");
                MessageToast.show("Background removed!");

            } catch (err) {
                console.error("RemoveBg error:", err);

                if (this.file) {
                    this._setLoaderText("Trying fallback method...");
                    try {
                        await this._canvasFallbackRemoveBg();
                    } catch (fallbackErr) {
                        console.error("Fallback error:", fallbackErr);
                        this.byId("statusText").setText("Failed. Check CDN.");
                        MessageToast.show("Background removal failed.");
                    }
                }
            }

            this.byId("loaderBox").setVisible(false);
            this.byId("removeBgBtn").setEnabled(true);
        },

        // ── FALLBACK ──
        _canvasFallbackRemoveBg: async function () {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = (e) => {
                    const img = new Image();
                    img.onload = () => {
                        const canvas  = document.createElement("canvas");
                        canvas.width  = img.naturalWidth;
                        canvas.height = img.naturalHeight;

                        const ctx = canvas.getContext("2d");
                        ctx.drawImage(img, 0, 0);

                        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                        const data      = imageData.data;

                        const bgR = data[0], bgG = data[1], bgB = data[2];
                        const threshold = 40;

                        for (let i = 0; i < data.length; i += 4) {
                            const r = data[i], g = data[i+1], b = data[i+2];
                            const dist = Math.sqrt(
                                (r - bgR)**2 + (g - bgG)**2 + (b - bgB)**2
                            );
                            if (dist < threshold) {
                                data[i + 3] = 0;
                            }
                        }

                        ctx.putImageData(imageData, 0, 0);

                        canvas.toBlob((blob) => {
                            this.resultBlob = blob;
                            const url       = URL.createObjectURL(blob);

                            const resultImg = document.createElement("img");
                            resultImg.src   = url;
                            resultImg.className = "removeBgImg";

                            const resultContainer = this.byId("resultImgContainer").getDomRef();
                            if (resultContainer) {
                                resultContainer.innerHTML = "";
                                resultContainer.appendChild(resultImg);
                            }

                            this._activateTab("result");
                            this.byId("downloadBtn").setVisible(true);
                            this.byId("statusText").setText("✓ Done (fallback mode)");
                            MessageToast.show("Fallback success!");
                            resolve();
                        }, "image/png");
                    };
                    img.onerror = reject;
                    img.src = e.target.result;
                };
                reader.onerror = reject;
                reader.readAsDataURL(this.file);
            });
        },

        onDownload: function () {
            if (!this.resultBlob) return;

            const baseName = this.file.name.replace(/\.[^.]+$/, "");
            const a        = document.createElement("a");
            a.href         = URL.createObjectURL(this.resultBlob);
            a.download     = baseName + "_no_bg.png";
            a.click();

            MessageToast.show("Downloaded: " + baseName + "_no_bg.png");
        },

        onShowOriginal: function () {
            this._activateTab("original");
        },

        onShowResult: function () {
            if (!this.resultBlob) {
                MessageToast.show("Please remove background first.");
                return;
            }
            this._activateTab("result");
        },

        _activateTab: function (tab) {
            const origView   = this.byId("originalView");
            const resultView = this.byId("resultView");
            const tabOrig    = this.byId("tabOriginal").getDomRef();
            const tabResult  = this.byId("tabResult").getDomRef();

            if (tab === "original") {
                origView.setVisible(true);
                resultView.setVisible(false);
                if (tabOrig) tabOrig.classList.add("previewTabActive");
                if (tabResult) tabResult.classList.remove("previewTabActive");
            } else {
                origView.setVisible(false);
                resultView.setVisible(true);
                if (tabResult) tabResult.classList.add("previewTabActive");
                if (tabOrig) tabOrig.classList.remove("previewTabActive");
            }
        },

        _setLoaderText: function (text) {
            const dom = this.byId("loaderText").getDomRef();
            if (dom) dom.textContent = text;
        },

        _reset: function () {
            this.file       = null;
            this.resultBlob = null;
            this.mode       = "auto";

            this.byId("uploadSection").setVisible(true);
            this.byId("mainSection").setVisible(false);
            this.byId("loaderBox").setVisible(false);
            this.byId("downloadBtn").setVisible(false);
            this.byId("statusText").setText("");
            this.byId("removeBgBtn").setEnabled(true);
            this.byId("tickAuto").setVisible(true);
            this.byId("tickForeground").setVisible(false);
            this.byId("fileName").setText("");

            const origContainer   = this.byId("originalImgContainer")?.getDomRef();
            const resultContainer = this.byId("resultImgContainer")?.getDomRef();

            if (origContainer) origContainer.innerHTML = "";
            if (resultContainer) resultContainer.innerHTML = "";
        }
    });
});