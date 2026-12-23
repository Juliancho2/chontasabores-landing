/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    /** Correo del administrador autenticado (solo en rutas /admin). */
    admin?: { email: string };
  }
}
