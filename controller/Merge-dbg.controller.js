sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast"
], function (Controller, MessageToast) {
    "use strict";

    return Controller.extend("jpf.zjindalpdf.controller.Merge", {

        files: [],

        onInit: function () {
            this.oRouter = sap.ui.core.UIComponent.getRouterFor(this);
            this.oRouter
                .getRoute("merge")
                .attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            this._reset();
        },

        // ── INITIAL FILE SELECT ──
        onSelectFiles: function () {
            this._openFilePicker();
        },

        // ── ADD MORE FILES ──
        onAddMore: function () {
            if (this.files.length >= 5) {
                MessageToast.show("Maximum 5 files allowed.");
                return;
            }
            this._openFilePicker();
        },

        _openFilePicker: function () {
            const input = document.createElement("input");
            input.type = "file";
            input.accept = "application/pdf";
            input.multiple = true;

            input.onchange = async (e) => {
                const selected = Array.from(e.target.files);
                const remaining = 5 - this.files.length;
                const toAdd = selected.slice(0, remaining);

                if (selected.length > remaining) {
                    MessageToast.show("Only " + remaining + " more file(s) can be added (max 5).");
                }

                for (const file of toAdd) {
                    this.files.push(file);
                }

                if (this.files.length < 2) {
                    MessageToast.show("Please select at least 2 PDF files.");
                    this.files = [];
                    return;
                }

                this.byId("uploadSection").setVisible(false);
                this.byId("mainSection").setVisible(true);

                await this._renderAllThumbnails();
                this._updateFileCount();
            };

            input.click();
        },

        // ── RENDER ALL THUMBNAILS ──
        _renderAllThumbnails: async function () {
            const grid = this.byId("thumbnailGrid").getDomRef();
            grid.innerHTML = "";

            for (let i = 0; i < this.files.length; i++) {
                const card = await this._buildThumbCard(this.files[i], i);
                grid.appendChild(card);
            }
        },

        _buildThumbCard: async function (file, index) {
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
            const page = await pdf.getPage(1);
            const viewport = page.getViewport({ scale: 0.45 });

            const canvas = document.createElement("canvas");
            canvas.width = viewport.width;
            canvas.height = viewport.height;

            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            await page.render({ canvasContext: ctx, viewport }).promise;

            const card = document.createElement("div");
            card.className = "thumbCard";
            card.dataset.index = index;

            const removeBtn = document.createElement("div");
            removeBtn.className = "thumbRemove";
            removeBtn.innerHTML = "&times;";
            removeBtn.onclick = () => this._removeFile(index);

            const nameEl = document.createElement("div");
            nameEl.className = "thumbName";
            nameEl.title = file.name;
            nameEl.textContent = file.name;

            card.appendChild(removeBtn);
            card.appendChild(canvas);
            card.appendChild(nameEl);

            return card;
        },

        // ── REMOVE FILE ──
        _removeFile: async function (index) {
            this.files.splice(index, 1);

            if (this.files.length === 0) {
                this._reset();
                return;
            }

            await this._renderAllThumbnails();
            this._updateFileCount();
        },

        _updateFileCount: function () {
            const count = this.files.length;
            this.byId("fileCountText").setText(
                count + " file" + (count > 1 ? "s" : "") + " selected"
            );
        },

        // ── MERGE ──
        onMerge: async function () {
            if (this.files.length < 2) {
                MessageToast.show("Please select at least 2 PDF files.");
                return;
            }

            this.byId("loaderBox").setVisible(true);

            try {
                const { PDFDocument } = PDFLib;
                const mergedPdf = await PDFDocument.create();

                for (const file of this.files) {
                    const arrayBuffer = await file.arrayBuffer();
                    const pdf = await PDFDocument.load(arrayBuffer);
                    const pages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
                    pages.forEach((page) => mergedPdf.addPage(page));
                }

                const mergedBytes = await mergedPdf.save();
                const blob = new Blob([mergedBytes], { type: "application/pdf" });

                const a = document.createElement("a");
                a.href = URL.createObjectURL(blob);
                a.download = "merged.pdf";
                a.click();

                MessageToast.show("Merged PDF downloaded!");

            } catch (err) {
                console.error("Merge error:", err);
                MessageToast.show("Merge failed. Please try again.");
            }

            this.byId("loaderBox").setVisible(false);
            this._reset();
        },

        // ── RESET ──
        _reset: function () {
            this.files = [];
            this.byId("uploadSection").setVisible(true);
            this.byId("mainSection").setVisible(false);
            this.byId("loaderBox").setVisible(false);
            this.byId("fileCountText").setText("");

            const grid = this.byId("thumbnailGrid") && this.byId("thumbnailGrid").getDomRef();
            if (grid) grid.innerHTML = "";
        }
    });
});