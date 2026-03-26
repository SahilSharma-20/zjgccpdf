sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast"
], function (Controller, MessageToast) {
    "use strict";

    return Controller.extend("jpf.zjindalpdf.controller.ExcelToPdf", {

        file: null,
        orientation: "landscape",

        onInit: function () {
            this.oRouter = sap.ui.core.UIComponent.getRouterFor(this);
            this.oRouter
                .getRoute("excelToPdf")
                .attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            this._reset();
        },

        onSelectFile: function () {
            const input = document.createElement("input");
            input.type = "file";
            input.accept = ".xlsx,.xls";

            input.onchange = (e) => {
                this.file = e.target.files[0];
                if (!this.file) return;

                this.byId("uploadSection").setVisible(false);
                this.byId("mainSection").setVisible(true);
                this.byId("fileName").setText(this.file.name);

                const container = this.byId("canvasContainer").getDomRef();
                container.innerHTML = `
                    <div class="fileInfoCard">
                        <div class="fileInfoIcon">📊</div>
                        <div class="fileInfoName">${this.file.name}</div>
                        <div class="fileInfoSize">${(this.file.size / 1024).toFixed(1)} KB</div>
                    </div>`;
            };

            input.click();
        },

        onSelectOrientation: function (oEvent) {
            const orient = oEvent.getSource().data("orient");
            this.orientation = orient;

            this.byId("tickPortrait").setVisible(orient === "portrait");
            this.byId("tickLandscape").setVisible(orient === "landscape");

            const portDom = this.byId("optPortrait").getDomRef();
            const landDom = this.byId("optLandscape").getDomRef();

            if (portDom && landDom) {
                if (orient === "portrait") {
                    portDom.classList.add("optionSelected");
                    landDom.classList.remove("optionSelected");
                } else {
                    landDom.classList.add("optionSelected");
                    portDom.classList.remove("optionSelected");
                }
            }
        },

        onConvert: async function () {
            if (!this.file) {
                MessageToast.show("Please select an Excel file first.");
                return;
            }

            this.byId("loaderBox").setVisible(true);

            try {
                const arrayBuffer = await this.file.arrayBuffer();
                const workbook = XLSX.read(arrayBuffer, { type: "array" });

                const { jsPDF } = window.jspdf;
                const doc = new jsPDF({ orientation: this.orientation, unit: "mm", format: "a4" });

                let isFirstSheet = true;

                workbook.SheetNames.forEach((sheetName) => {
                    const worksheet = workbook.Sheets[sheetName];
                    const data = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" });

                    if (!data || data.length === 0) return;

                    if (!isFirstSheet) {
                        doc.addPage("a4", this.orientation);
                    }
                    isFirstSheet = false;

                    // Sheet name as title
                    doc.setFontSize(13);
                    doc.setFont(undefined, "bold");
                    doc.text(sheetName, 14, 14);

                    // Table rows
                    const head = [data[0].map(String)];
                    const body = data.slice(1).map((row) => row.map(String));

                    doc.autoTable({
                        head: head,
                        body: body,
                        startY: 20,
                        styles: { fontSize: 8, cellPadding: 2 },
                        headStyles: { fillColor: [229, 57, 53], textColor: 255, fontStyle: "bold" },
                        alternateRowStyles: { fillColor: [248, 250, 252] },
                        margin: { left: 14, right: 14 }
                    });
                });

                const baseName = this.file.name.replace(/\.[^.]+$/, "");
                doc.save(baseName + ".pdf");
                MessageToast.show("PDF downloaded!");

            } catch (err) {
                console.error("ExcelToPdf error:", err);
                MessageToast.show("Conversion failed. Please try again.");
            }

            this.byId("loaderBox").setVisible(false);
            this._reset();
        },

        _reset: function () {
            this.file = null;
            this.orientation = "landscape";
            this.byId("uploadSection").setVisible(true);
            this.byId("mainSection").setVisible(false);
            this.byId("loaderBox").setVisible(false);
            this.byId("tickPortrait").setVisible(false);
            this.byId("tickLandscape").setVisible(true);

            setTimeout(() => {
                const portDom = this.byId("optPortrait") && this.byId("optPortrait").getDomRef();
                const landDom = this.byId("optLandscape") && this.byId("optLandscape").getDomRef();
                if (portDom) portDom.classList.remove("optionSelected");
                if (landDom) landDom.classList.add("optionSelected");
            }, 100);
        }
    });
});