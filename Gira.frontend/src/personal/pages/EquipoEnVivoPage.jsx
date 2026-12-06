import PestanasModulo from '../../navegacion/PestanasModulo.jsx';
import EquipoEnVivo from '../components/EquipoEnVivo.jsx';
import '../personal.css';

// Equipo en vivo (Personal): quién está trabajando ahora y desde cuándo, según el ponche de entrada.
// Solo lo ven el Gerente y el Administrador; las rutas las protege App.jsx.
export default function EquipoEnVivoPage() {
  return (
    <section className="page-section enter personal-page">
      <div className="page-heading-row">
        <div>
          <span className="eyebrow">PERSONAL Y TURNOS</span>
          <h1>Equipo en vivo</h1>
          <p>Quién está trabajando ahora y desde cuándo, según el ponche de entrada.</p>
        </div>
      </div>

      <PestanasModulo moduloId="personal" />

      <EquipoEnVivo />
    </section>
  );
}
