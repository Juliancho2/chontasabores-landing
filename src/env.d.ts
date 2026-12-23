/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    /** Correo del administrador autenticado (solo en rutas /admin). */
    admin?: { email: string };
  }
}

/** Diálogo de confirmación del panel (componente Confirmar.astro). */
interface Window {
  confirmar: (o: {
    titulo: string;
    mensaje: string;
    ok?: string;
    cancelo?: string;
    kicker?: string;
  }) => Promise<boolean>;
}
