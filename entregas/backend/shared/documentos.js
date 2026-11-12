// Documentos descargables (como las exportaciones de ConviData): PDF con pdfkit y Excel con exceljs.
// Se generan en memoria y se devuelven como Buffer; nunca se guardan en disco.
const PDFDocument = require("pdfkit");
const ExcelJS = require("exceljs");

const clp = (n) => "$" + Math.round(Number(n) || 0).toLocaleString("es-CL");

// PDF tamaño carta con encabezado de Fukusuke. contenido(doc, h) dibuja el cuerpo usando los ayudantes h.
function pdf(titulo, subtitulo, contenido) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "LETTER", margin: 50, info: { Title: titulo, Author: "Fukusuke Sushi-Delivery", Producer: "Fukusuke backend" } });
    const partes = [];
    doc.on("data", (c) => partes.push(c));
    doc.on("end", () => resolve(Buffer.concat(partes)));
    doc.on("error", reject);

    const ancho = doc.page.width - 100;
    doc.font("Helvetica-Bold").fontSize(16).fillColor("#1E3A8A").text("Fukusuke Sushi-Delivery", { align: "left" });
    doc.font("Helvetica").fontSize(9).fillColor("#1F2937").text("Maipú, Región Metropolitana");
    doc.moveDown(0.6);
    doc.font("Helvetica-Bold").fontSize(13).fillColor("#000000").text(titulo);
    if (subtitulo) doc.font("Helvetica").fontSize(9).fillColor("#1F2937").text(subtitulo);
    doc.moveTo(50, doc.y + 6).lineTo(50 + ancho, doc.y + 6).strokeColor("#991B1B").lineWidth(1).stroke();
    doc.moveDown(1.2);

    const h = {
      seccion(t) {
        if (doc.y > doc.page.height - 120) doc.addPage();
        doc.moveDown(0.4).font("Helvetica-Bold").fontSize(11).fillColor("#1E3A8A").text(t).moveDown(0.3);
      },
      dato(etiqueta, valor) {
        doc.font("Helvetica-Bold").fontSize(10).fillColor("#000000").text(`${etiqueta}: `, { continued: true })
          .font("Helvetica").text(String(valor));
      },
      // columnas: [{ titulo, ancho (proporción), alinear }]; filas: arreglo de arreglos de texto
      tabla(columnas, filas) {
        const total = columnas.reduce((a, c) => a + c.ancho, 0);
        const xs = []; let x = 50;
        for (const c of columnas) { xs.push(x); x += (c.ancho / total) * ancho; }
        const anchoCol = (i) => (columnas[i].ancho / total) * ancho - 6;
        const fila = (vals, negrita, fondo) => {
          if (doc.y > doc.page.height - 70) doc.addPage();
          const y = doc.y;
          if (fondo) doc.rect(50, y - 2, ancho, 16).fill(fondo);
          doc.font(negrita ? "Helvetica-Bold" : "Helvetica").fontSize(9).fillColor("#000000");
          vals.forEach((v, i) => doc.text(String(v), xs[i] + 3, y, { width: anchoCol(i), align: columnas[i].alinear || "left", lineBreak: false, ellipsis: true }));
          doc.x = 50; doc.y = y + 16;
        };
        fila(columnas.map((c) => c.titulo), true, "#E5E7EB");
        if (!filas.length) fila(columnas.map((_, i) => (i === 0 ? "Sin datos en el período" : "")), false);
        filas.forEach((f, i) => fila(f, false, i % 2 ? "#F9FAFB" : null));
        doc.moveDown(0.5);
      },
      doc,
    };
    contenido(doc, h);
    const generado = `Generado el ${new Date().toLocaleString("es-CL", { timeZone: "America/Santiago" })}`;
    doc.moveDown(1).font("Helvetica").fontSize(8).fillColor("#6B7280").text(generado, 50, doc.y, { align: "right", width: ancho });
    doc.end();
  });
}

// Excel: hojas = [{ nombre, columnas: [{ titulo, clave, ancho, formato }], filas: [objetos] }]
async function excel(titulo, hojas) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Fukusuke Sushi-Delivery";
  wb.title = titulo;
  wb.created = new Date();
  for (const hoja of hojas) {
    const ws = wb.addWorksheet(hoja.nombre);
    ws.columns = hoja.columnas.map((c) => ({ header: c.titulo, key: c.clave, width: c.ancho || 16, style: c.formato ? { numFmt: c.formato } : {} }));
    ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
    hoja.filas.forEach((f) => ws.addRow(f));
    ws.views = [{ state: "frozen", ySplit: 1 }];
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const FORMATO_CLP = '"$"#,##0';
const TIPO_PDF = "application/pdf";
const TIPO_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// Envía un archivo como descarga (nombre sin caracteres raros)
function enviarArchivo(res, buffer, tipo, nombre) {
  res.set({
    "Content-Type": tipo,
    "Content-Disposition": `attachment; filename="${nombre.replace(/[^\w.-]/g, "_")}"`,
    "Content-Length": String(buffer.length),
    "Cache-Control": "no-store",
  });
  res.status(200).end(buffer);
}

module.exports = { pdf, excel, clp, enviarArchivo, FORMATO_CLP, TIPO_PDF, TIPO_XLSX };
