sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast"
], function (Controller, MessageToast) {
    "use strict";

    return Controller.extend("jpf.zjindalpdf.controller.WordToPdf", {

        file: null,
        mode: "normal",

        onInit: function () {
            this.oRouter = sap.ui.core.UIComponent.getRouterFor(this);
            this.oRouter
                .getRoute("wordToPdf")
                .attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            this._reset();
        },

        onSelectFile: function () {
            const input = document.createElement("input");
            input.type = "file";
            input.accept = ".docx,.doc";

            input.onchange = (e) => {
                this.file = e.target.files[0];
                if (!this.file) return;

                this.byId("uploadSection").setVisible(false);
                this.byId("mainSection").setVisible(true);
                this.byId("fileName").setText(this.file.name);

                const container = this.byId("canvasContainer").getDomRef();
                container.innerHTML = `
                    <div class="fileInfoCard">
                        <div class="fileInfoIcon">📄</div>
                        <div class="fileInfoName">${this.file.name}</div>
                        <div class="fileInfoSize">${(this.file.size / 1024).toFixed(1)} KB</div>
                    </div>`;
            };

            input.click();
        },

        onSelectMode: function (oEvent) {
            const mode = oEvent.getSource().data("mode");
            this.mode = mode;

            this.byId("tickNormal").setVisible(mode === "normal");
            this.byId("tickCompact").setVisible(mode === "compact");

            const normDom = this.byId("optNormal").getDomRef();
            const compDom = this.byId("optCompact").getDomRef();

            if (normDom && compDom) {
                if (mode === "normal") {
                    normDom.classList.add("optionSelected");
                    compDom.classList.remove("optionSelected");
                } else {
                    compDom.classList.add("optionSelected");
                    normDom.classList.remove("optionSelected");
                }
            }
        },

        onConvert: async function () {
            if (!this.file) {
                MessageToast.show("Please select a Word file first.");
                return;
            }

            this.byId("loaderBox").setVisible(true);

            try {
                const arrayBuffer = await this.file.arrayBuffer();
                const result = await mammoth.extractRawText({ arrayBuffer });
                const rawText = result.value;

                const { jsPDF } = window.jspdf;
                const fontSize = this.mode === "compact" ? 9 : 11;
                const lineHeight = this.mode === "compact" ? 5 : 7;

                const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
                doc.setFontSize(fontSize);

                const pageW = doc.internal.pageSize.getWidth();
                const pageH = doc.internal.pageSize.getHeight();
                const marginX = 15;
                const marginY = 15;
                const maxLineW = pageW - marginX * 2;
                let curY = marginY;

                const paragraphs = rawText.split(/\n+/);

                paragraphs.forEach((para) => {
                    if (!para.trim()) {
                        curY += lineHeight;
                        return;
                    }

                    const lines = doc.splitTextToSize(para.trim(), maxLineW);

                    lines.forEach((line) => {
                        if (curY + lineHeight > pageH - marginY) {
                            doc.addPage();
                            curY = marginY;
                        }
                        doc.text(line, marginX, curY);
                        curY += lineHeight;
                    });

                    curY += lineHeight * 0.5;
                });

                const baseName = this.file.name.replace(/\.[^.]+$/, "");
                doc.save(baseName + ".pdf");
                MessageToast.show("PDF downloaded!");

            } catch (err) {
                console.error("WordToPdf error:", err);
                MessageToast.show("Conversion failed. Please try again.");
            }

            this.byId("loaderBox").setVisible(false);
            this._reset();
        },

        _reset: function () {
            this.file = null;
            this.mode = "normal";
            this.byId("uploadSection").setVisible(true);
            this.byId("mainSection").setVisible(false);
            this.byId("loaderBox").setVisible(false);
            this.byId("tickNormal").setVisible(true);
            this.byId("tickCompact").setVisible(false);

            setTimeout(() => {
                const normDom = this.byId("optNormal") && this.byId("optNormal").getDomRef();
                const compDom = this.byId("optCompact") && this.byId("optCompact").getDomRef();
                if (normDom) normDom.classList.add("optionSelected");
                if (compDom) compDom.classList.remove("optionSelected");
            }, 100);
        }
    });
});