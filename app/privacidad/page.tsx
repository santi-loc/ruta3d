import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacidad | Ruta 3D",
  description: "Información sobre privacidad en Ruta 3D.",
  alternates: {
    canonical: "/privacidad",
  },
};

export default function PrivacyPage() {
  return (
    <main className="legal-page">
      <div className="legal-page-inner">
        <Link href="/" className="legal-back">← Volver a Ruta 3D</Link>
        <h1>Privacidad</h1>
        <p className="legal-lead">Ruta 3D es un comparador de ofertas de impresión 3D. Esta página explica, de forma simple, qué información usa el sitio.</p>
        <section>
          <h2>Datos de las ofertas</h2>
          <p>Mostramos información pública de catálogos de tiendas conectadas, como nombre de producto, precio, disponibilidad, imagen y enlace de la oferta.</p>
        </section>
        <section>
          <h2>Datos de navegación</h2>
          <p>La preferencia de tema claro u oscuro y los productos guardados se almacenan solamente en tu navegador. El sitio no ofrece registro de compradores ni procesa pagos.</p>
        </section>
        <section>
          <h2>Publicaciones de impresoras usadas</h2>
          <p>Los avisos publicados, fotos, localidades aproximadas y contactos comerciales autorizados se guardan en una base de datos compartida y solo pueden verse públicamente después de una aprobación de moderación. Los avisos pendientes y rechazados solo son visibles para su propietario y el equipo de moderación. No publiques domicilios, imágenes de personas ni datos de contacto personales. El navegador conserva un identificador privado que permite editar o eliminar tus avisos; no se comparte con los visitantes. Los borradores anteriores no se publican automáticamente.</p>
        </section>
        <section>
          <h2>Métricas de uso</h2>
          <p>Registramos búsquedas realizadas dentro del comparador, cantidad de resultados, filtros generales y clics hacia tiendas u ofertas. También usamos Vercel Analytics para conocer el uso general y el rendimiento del sitio. Esta información se utiliza para mejorar el catálogo, detectar búsquedas sin resultados y entender qué ofertas resultan útiles.</p>
          <p>No usamos estas métricas para completar una compra ni recibimos datos de pago. Las consultas de búsqueda pueden conservar las palabras escritas por la persona, por lo que recomendamos no ingresar información personal en el buscador.</p>
        </section>
        <section>
          <h2>Enlaces a tiendas</h2>
          <p>Al abrir una oferta, visitás el sitio de la tienda correspondiente. Sus políticas de privacidad y condiciones aplican a cualquier dato que compartas o compra que realices allí.</p>
        </section>
        <section>
          <h2>Contacto</h2>
          <p>Para consultar sobre esta política o pedir acceso, corrección o eliminación de información vinculada con una consulta, escribinos a <a href="mailto:lok3d.co@gmail.com">lok3d.co@gmail.com</a>.</p>
        </section>
      </div>
    </main>
  );
}
