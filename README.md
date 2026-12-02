# Valtorino · Puerto de Montaña

Muestrario bilingüe con catálogo, variantes, bolsa de compra y pedidos simulados. La aplicación está en `dist/` y no necesita un paso de compilación.

## Abrir en local

```sh
python3 -m http.server 8000 --directory dist
```

Abrí http://localhost:8000. El catálogo tiene 35 fichas y 315 fotos. Las galerías se cargan por producto cuando se abre la ficha.

## Configuración de la tienda

- `dist/catalog.js` contiene títulos bilingües, variantes de color, disponibilidad y precios base en colones.
- `dist/app.js` contiene el umbral de retiro, la tarifa de envío y el tipo de cambio de demostración. El subtotal siempre se calcula sobre el precio base en CRC.
- El idioma, la moneda y la bolsa se guardan en el navegador. Los datos de prueba que se ingresan en el pedido se mantienen en memoria y se descartan al finalizarlo.
- Los precios, las medidas, la disponibilidad, los plazos y las fechas de novedades son de muestra. El checkout no cobra, no incorpora una pasarela y no envía pedidos.
- Las imágenes son conceptuales. Revisar las muestras, las condiciones comerciales y el canal de atención antes de habilitar ventas reales.

## Referencias de precios y políticas

- [Cultura Textil Costa Rica · Hoodie boxy](https://www.culturatextil.cr/products/sudadera-boxy)
- [Zara Costa Rica · Gorras](https://www.zara.com/cr/es/hombre-accesorios-sombreros-gorras-l546.html)
- [Zara Costa Rica · Chaquetas casuales](https://www.zara.com/cr/es/hombre-chaquetas-casual-l646.html)
- [MEIC · Comercio electrónico](https://www.meic.go.cr/wp-content/uploads/2025/06/CharlaComercio-electronico-2025.pdf)
