sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast"
], function (Controller, MessageToast) {
    "use strict";

    return Controller.extend("jpf.zjindalpdf.controller.PdfToExcel", {

        file: null,
        mode: "table",

        onInit: function () {
            this.oRouter = sap.ui.core.UIComponent.getRouterFor(this);
            this.oRouter
                .getRoute("pdfToExcel")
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

                await this._renderPDFPreview(this.file);
            };

            input.click();
        },

        _renderPDFPreview: async function (file) {
            const pdf = await pdfjsLib.getDocument(await file.arrayBuffer()).promise;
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

        onSelectMode: function (oEvent) {
            const mode = oEvent.getSource().data("mode");
            this.mode = mode;

            this.byId("tickTable").setVisible(mode === "table");
            this.byId("tickText").setVisible(mode === "text");

            const tableDom = this.byId("optTable").getDomRef();
            const textDom = this.byId("optText").getDomRef();

            if (tableDom && textDom) {
                if (mode === "table") {
                    tableDom.classList.add("optionSelected");
                    textDom.classList.remove("optionSelected");
                } else {
                    textDom.classList.add("optionSelected");
                    tableDom.classList.remove("optionSelected");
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
                const allRows = [];

                for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
                    const page = await pdf.getPage(pageNum);
                    const textContent = await page.getTextContent();

                    if (this.mode === "text") {
                        // Text mode: each line = one row, one cell
                        let lastY = null;
                        let lineText = "";

                        textContent.items.forEach((item) => {
                            const y = item.transform ? Math.round(item.transform[5]) : 0;
                            if (lastY !== null && Math.abs(y - lastY) > 4) {
                                if (lineText.trim()) allRows.push([lineText.trim()]);
                                lineText = "";
                            }
                            lineText += item.str + " ";
                            lastY = y;
                        });
                        if (lineText.trim()) allRows.push([lineText.trim()]);

                    } else {
                        // Table mode: group items by Y position into columns
                        const lineMap = {};

                        textContent.items.forEach((item) => {
                            const y = Math.round(item.transform[5] / 5) * 5;
                            const x = Math.round(item.transform[4]);
                            if (!lineMap[y]) lineMap[y] = [];
                            lineMap[y].push({ x, text: item.str });
                        });

                        const sortedYs = Object.keys(lineMap)
                            .map(Number)
                            .sort((a, b) => b - a);

                        sortedYs.forEach((y) => {
                            const cells = lineMap[y]
                                .sort((a, b) => a.x - b.x)
                                .map((c) => c.text);
                            if (cells.join("").trim()) allRows.push(cells);
                        });
                    }

                    // Page separator
                    if (pageNum < pdf.numPages) {
                        allRows.push([`--- Page ${pageNum + 1} ---`]);
                    }
                }

                const wb = XLSX.utils.book_new();
                const ws = XLSX.utils.aoa_to_sheet(allRows);

                // Auto column width
                const colWidths = allRows.reduce((acc, row) => {
                    row.forEach((cell, i) => {
                        acc[i] = Math.max(acc[i] || 10, String(cell).length + 2);
                    });
                    return acc;
                }, []);
                ws["!cols"] = colWidths.map((w) => ({ wch: Math.min(w, 50) }));

                XLSX.utils.book_append_sheet(wb, ws, "Sheet1");

                const baseName = this.file.name.replace(/\.pdf$/i, "");
                XLSX.writeFile(wb, baseName + ".xlsx");
                MessageToast.show("Excel file downloaded!");

            } catch (err) {
                console.error("PdfToExcel error:", err);
                MessageToast.show("Conversion failed. Please try again.");
            }

            this.byId("loaderBox").setVisible(false);
            this._reset();
        },

        _reset: function () {
            this.file = null;
            this.mode = "table";
            this.byId("uploadSection").setVisible(true);
            this.byId("mainSection").setVisible(false);
            this.byId("loaderBox").setVisible(false);
            this.byId("tickTable").setVisible(true);
            this.byId("tickText").setVisible(false);

            setTimeout(() => {
                const tableDom = this.byId("optTable") && this.byId("optTable").getDomRef();
                const textDom = this.byId("optText") && this.byId("optText").getDomRef();
                if (tableDom) tableDom.classList.add("optionSelected");
                if (textDom) textDom.classList.remove("optionSelected");
            }, 100);
        }
    });
});