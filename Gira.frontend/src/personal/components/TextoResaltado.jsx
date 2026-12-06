import { Fragment } from 'react';
import { resaltarCoincidencias } from '../personalFormato.js';

// Muestra un texto con las letras que coinciden con la búsqueda marcadas en amarillo, como Ctrl+F.
// Sin búsqueda, muestra el texto tal cual.
export default function TextoResaltado({ texto, busqueda }) {
  return resaltarCoincidencias(texto, busqueda).map((parte, i) => (
    parte.resaltado
      ? <mark key={i} className="resaltado-busqueda">{parte.texto}</mark>
      : <Fragment key={i}>{parte.texto}</Fragment>
  ));
}
