# Valtorino · Puerto de Montaña

Muestrario bilingüe con 35 productos y 315 fotos. El catálogo, las galerías, la bolsa y el recorrido de compra simulado se ejecutan en el navegador. Los archivos estáticos de la tienda están en la raíz del repositorio.

## Vistas de producto en 3D

Cada ficha ofrece tres fotos y una cuarta vista 3D. Las 35 mallas se construyen en `product-models.js`. Cada malla se combina con los colores de `catalog.js` para cubrir las 105 variantes. El visor se carga al abrir esa vista y permite rotación con ratón, teclado o gestos, zoom y descarga de la variante en GLB.

La vista interactiva requiere WebGL 2. Si el navegador no puede dibujarla, la ficha permite descargar el modelo o regresar a la galería. Los modelos representan las formas y los detalles del muestrario. Para verificar tolerancias milimétricas se necesitan medidas, patrones o escaneos físicos.

## GitHub Pages

En [Settings → Pages](https://github.com/alvaroporras2002-coder/valtorino/settings/pages), elegí **Deploy from a branch**, seleccioná **main** y **/(root)** y guardá. Una vez que GitHub termine el despliegue, la dirección de la tienda será [alvaroporras2002-coder.github.io/valtorino](https://alvaroporras2002-coder.github.io/valtorino/). Los siguientes cambios en esta rama se publican desde la misma fuente.

## Abrir en local

```sh
python3 -m http.server 8000
```

Abrí http://localhost:8000. Las galerías se cargan por producto cuando se abre su ficha.

## Identidad de Puerto de Montaña

La referencia de diseño es la galería de marca de 56 imágenes. `styles.css` reúne la paleta y las reglas de composición. La base usa papel `#F3EFE6`, hueso `#E6DDCC`, verde bosque `#222E27`, negro lavado `#292B2A` y acento `#95483B`. Los títulos usan Georgia, la interfaz usa la tipografía del sistema y la firma se sirve como SVG.

La paleta de colección complementa esa base con avena `#C9AE8C`, tabaco `#76543E`, gris niebla `#CDCFCA` y azul tinta `#283543` para las piezas y el material editorial.

- Las láminas 33–36 y 39–41 guían Inicio, Tienda, Producto, Pedido, Drivers Club, Novedades y Ayuda.
- `assets/collection/` contiene las 15 fotografías conceptuales extraídas de la galería en WebP. Se usan en las páginas editoriales y de ayuda. La portada usa el video de gorras y las fichas del catálogo retienen sus fotografías por variante.
- El lookbook se abre en `#lookbook` y sus ediciones para descargar están en `assets/docs/`. `#ayuda` reúne tallas, cuidados, envíos, cambios y contacto. Al cambiar medidas orientativas en la web, actualizá también las dos ediciones del PDF.

## Configuración de la tienda

- `catalog.js` contiene títulos y descripciones en español e inglés, variantes de color, disponibilidad y precios base en colones.
- `app.js` contiene el umbral de retiro, la tarifa de envío y el tipo de cambio de demostración. El subtotal siempre se calcula sobre el precio base en CRC.
- En `clubEvents` de `app.js` se actualizan la fecha, la confirmación y los detalles del encuentro en ambos idiomas. Agregá sus fotos WebP a `assets/` e indicá el nombre sin extensión y el texto alternativo por idioma en `photos`. El calendario toma la fecha del mismo evento.
- El idioma, la moneda y la bolsa se guardan en el navegador. Los datos de prueba del pedido se mantienen en memoria hasta finalizar la simulación.
- Los precios, las medidas, la disponibilidad, los plazos y las fechas de novedades son de muestra. El checkout simula pedidos localmente.
- Revisá las muestras, las condiciones comerciales y el canal de atención antes de habilitar ventas reales en un alojamiento comercial.

## Referencias de precios y políticas

- [Cultura Textil Costa Rica · Hoodie boxy](https://www.culturatextil.cr/products/sudadera-boxy)
- [Zara Costa Rica · Gorras](https://www.zara.com/cr/es/hombre-accesorios-sombreros-gorras-l546.html)
- [Zara Costa Rica · Chaquetas casuales](https://www.zara.com/cr/es/hombre-chaquetas-casual-l646.html)
- [MEIC · Comercio electrónico](https://www.meic.go.cr/wp-content/uploads/2025/06/CharlaComercio-electronico-2025.pdf)
