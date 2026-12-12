// server/test/api.test.js - Pruebas de integración de la API (contra la base real de Neon)
//
// Levanta la app en un puerto efímero, crea su propio usuario coordinador y borra
// todo lo que genera. No depende del seed salvo para los listados de solo lectura.

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import bcryptjs from "bcryptjs";
import { createApp } from "../src/app.js";
import { prisma } from "../src/prisma.js";

const PNG_1X1 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const FOTO_DATA_URL = `data:image/png;base64,${PNG_1X1}`;

// Zona aislada (fuera del corredor y del seed), para que la deduplicación sea determinista y
// las pruebas nunca se fusionen con datos reales.
const BASE_LAT = -9.5;
const BASE_LON = -75.0;
const GRADOS_30M = 0.00027;
const GRADOS_110M = 0.001;

const CORREO = `prueba-${randomUUID().slice(0, 8)}@infraalerta.test`;
const CLAVE = "Prueba-2026!";

const triajeBase = (extra = {}) => ({
  severidad: 3,
  tituloSugerido: "Prueba de integración",
  diagnosticoTecnico: "Diagnóstico de prueba",
  maquinariaSugerida: ["retroexcavadora"],
  materialesSugeridos: ["hormigón"],
  costoEstimadoSoles: 10000,
  cuadrillasRequeridas: 1,
  poblacionAfectadaEstimada: 500,
  ...extra
});

let server;
let url;
let token;
const incidentesCreados = new Set();
const planesCreados = new Set();

async function http(ruta, { method = "GET", body, auth = false } = {}) {
  const res = await fetch(`${url}${ruta}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(auth ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

async function crearReporte(extra = {}) {
  const r = await http("/api/incidentes", {
    method: "POST",
    body: {
      clientId: randomUUID(),
      tipoInfraestructura: "PUENTE",
      gpsLat: BASE_LAT,
      gpsLon: BASE_LON,
      distrito: "Túcume",
      descripcion: "Prueba",
      triajeDiagnostico: triajeBase(),
      ...extra
    }
  });
  // Solo se borra lo que la prueba creó (201). Un 200 es una fusión con un incidente que no es suyo.
  if (r.status === 201 && r.data?.incidente?.id) incidentesCreados.add(r.data.incidente.id);
  return r;
}

describe("API - InfraAlerta SysInfo", () => {
  before(async () => {
    server = createApp().listen(0, "127.0.0.1");
    await once(server, "listening");
    url = `http://127.0.0.1:${server.address().port}`;

    await prisma.usuario.create({
      data: {
        email: CORREO,
        password_hash: await bcryptjs.hash(CLAVE, 10),
        nombre: "Coordinador de prueba",
        rol: "coordinador"
      }
    });
  });

  after(async () => {
    const ids = [...incidentesCreados];
    await prisma.incidenteDano.deleteMany({ where: { id: { in: ids } } }); // reportes en cascada
    await prisma.planRecuperacion.deleteMany({ where: { id: { in: [...planesCreados] } } });
    await prisma.usuario.deleteMany({ where: { email: CORREO } });
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
    await prisma.$disconnect();
  });

  describe("Salud y autenticación", () => {
    it("GET /api/salud responde con la base conectada", async () => {
      const { status, data } = await http("/api/salud");
      assert.equal(status, 200);
      assert.equal(data.ok, true);
      assert.equal(data.base_datos, "conectada");
    });

    it("POST /api/auth/login entrega token y rol", async () => {
      const { status, data } = await http("/api/auth/login", {
        method: "POST",
        body: { email: CORREO, password: CLAVE }
      });
      assert.equal(status, 200);
      assert.ok(data.token);
      assert.equal(data.usuario.rol, "coordinador");
      token = data.token;
    });

    it("POST /api/auth/login rechaza una clave incorrecta", async () => {
      const { status } = await http("/api/auth/login", {
        method: "POST",
        body: { email: CORREO, password: "incorrecta" }
      });
      assert.equal(status, 401);
    });

    it("GET /api/auth/perfil exige token y devuelve el usuario", async () => {
      assert.equal((await http("/api/auth/perfil")).status, 401);
      const { status, data } = await http("/api/auth/perfil", { auth: true });
      assert.equal(status, 200);
      assert.equal(data.email, CORREO);
    });
  });

  describe("Lectura", () => {
    it("GET /api/resumen devuelve los KPIs numéricos", async () => {
      const { status, data } = await http("/api/resumen");
      assert.equal(status, 200);
      for (const k of [
        "totalIncidentesActivos",
        "incidentesCriticos",
        "obrasRecuperadas",
        "poblacionTotalAfectada",
        "presupuestoTotalRequerido"
      ]) {
        assert.equal(typeof data[k], "number", k);
      }
      assert.equal(typeof data.incidentesPorDistrito, "object");
    });

    it("GET /api/infraestructura-critica lista y filtra por distrito", async () => {
      const todos = await http("/api/infraestructura-critica");
      assert.equal(todos.status, 200);
      assert.ok(todos.data.length >= 20);

      const filtrado = await http("/api/infraestructura-critica?distrito=Jayanca");
      assert.ok(filtrado.data.length > 0);
      assert.ok(filtrado.data.every((i) => i.distrito === "Jayanca"));
    });

    it("GET /api/incidentes viene ordenado por criticidad descendente", async () => {
      const { status, data } = await http("/api/incidentes");
      assert.equal(status, 200);
      assert.ok(data.length > 0);
      for (let i = 1; i < data.length; i++) {
        assert.ok(data[i - 1].indiceCriticidad >= data[i].indiceCriticidad);
      }
      assert.equal(typeof data[0].poblacionAfectada, "number");
      assert.equal(typeof data[0].cuadrillasRequeridas, "number");
    });

    it("GET /api/incidentes/:id devuelve el detalle y 404 si no existe", async () => {
      const lista = await http("/api/incidentes?estado=REPORTADO");
      const detalle = await http(`/api/incidentes/${lista.data[0].id}`);
      assert.equal(detalle.status, 200);
      assert.ok(Array.isArray(detalle.data.reportesCiudadanos));
      assert.ok(Array.isArray(detalle.data.infraestructurasCercanas));

      assert.equal((await http("/api/incidentes/no-existe")).status, 404);
    });
  });

  describe("Triaje con visión", () => {
    it("POST /api/triaje-imagen devuelve un análisis y declara su modo", async (t) => {
      const { status, data } = await http("/api/triaje-imagen", {
        method: "POST",
        body: {
          imagenBase64: PNG_1X1,
          mimeType: "image/png",
          descripcionOpcional: "Puente con grietas severas",
          distrito: "Túcume"
        }
      });
      assert.equal(status, 200);
      assert.ok(["GEMINI_VISION", "MOTOR_HEURISTICO_RESPALDO"].includes(data.modoAnalisis));
      assert.ok(Number.isInteger(data.severidad) && data.severidad >= 1 && data.severidad <= 5);
      assert.ok(data.diagnosticoTecnico);
      t.diagnostic(`modoAnalisis = ${data.modoAnalisis}`);
      console.log(`    modoAnalisis: ${data.modoAnalisis}`);
    });

    it("POST /api/triaje-imagen rechaza una imagen vacía", async () => {
      const { status } = await http("/api/triaje-imagen", { method: "POST", body: { imagenBase64: "" } });
      assert.equal(status, 400);
    });
  });

  describe("Simulador", () => {
    it("POST /api/simulador/optimizar respeta presupuesto y cuadrillas", async () => {
      const presupuesto = 200000;
      const cuadrillas = 3;
      const { status, data } = await http("/api/simulador/optimizar", {
        method: "POST",
        body: { presupuestoSoles: presupuesto, maxCuadrillas: cuadrillas }
      });
      assert.equal(status, 200);
      assert.ok(data.seleccionados.length > 0);

      const costo = data.seleccionados.reduce((s, o) => s + o.costoEstimadoSoles, 0);
      const crews = data.seleccionados.reduce((s, o) => s + o.cuadrillasRequeridas, 0);
      assert.ok(costo <= presupuesto, `costo ${costo} > presupuesto`);
      assert.ok(crews <= cuadrillas, `cuadrillas ${crews} > ${cuadrillas}`);
      assert.equal(data.resumen.presupuestoUsadoSoles, costo);
      assert.equal(data.resumen.totalObrasAprobadas, data.seleccionados.length);
      assert.ok(data.resumen.poblacionRecuperada > 0);
      assert.ok(
        data.descartados.every((d) =>
          ["PRESUPUESTO_INSUFICIENTE", "CUADRILLAS_INSUFICIENTES", "VALOR_RELATIVO_BAJO"].includes(d.motivoDescarte)
        )
      );
    });

    it("POST /api/simulador/optimizar rechaza valores fuera de rango", async () => {
      const casos = [
        { presupuestoSoles: 0, maxCuadrillas: 3 },
        { presupuestoSoles: 99_000_000, maxCuadrillas: 3 },
        { presupuestoSoles: 100000, maxCuadrillas: 0 },
        { presupuestoSoles: 100000, maxCuadrillas: 999 }
      ];
      for (const body of casos) {
        const { status } = await http("/api/simulador/optimizar", { method: "POST", body });
        assert.equal(status, 400, JSON.stringify(body));
      }
    });
  });

  describe("Reporte offline-first", () => {
    it("crea un incidente con expediente correlativo y foto en data URL", async () => {
      const { status, data } = await crearReporte({ fotoUrl: FOTO_DATA_URL });
      assert.equal(status, 201);
      assert.equal(data.fusionado, false);
      assert.match(data.incidente.metadata.codigo_expediente, /^EXP-TUC-\d{3}$/);
      assert.equal(data.incidente.poblacionAfectada, 500);
      assert.equal(data.incidente.cuadrillasRequeridas, 1);

      const detalle = await http(`/api/incidentes/${data.incidente.id}`);
      assert.equal(detalle.data.reportesCiudadanos[0].fotoUrl, FOTO_DATA_URL);
    });

    it("es idempotente: repetir el clientId no duplica", async () => {
      const clientId = randomUUID();
      const lat = BASE_LAT - 0.01;
      const primero = await crearReporte({ clientId, gpsLat: lat });
      const repetido = await crearReporte({ clientId, gpsLat: lat });

      assert.equal(primero.status, 201);
      assert.equal(repetido.status, 200);
      assert.equal(repetido.data.repetido, true);
      assert.equal(repetido.data.incidente.id, primero.data.incidente.id);
      assert.equal(repetido.data.incidente.numeroReportes, 1);
    });

    it("fusiona reportes del mismo tipo a menos de 50 m y recalcula criticidad", async () => {
      const lat = BASE_LAT - 0.02;
      const a = await crearReporte({ gpsLat: lat, triajeDiagnostico: triajeBase({ severidad: 2 }) });
      const b = await crearReporte({
        gpsLat: lat + GRADOS_30M,
        triajeDiagnostico: triajeBase({ severidad: 4 })
      });

      assert.equal(b.status, 200);
      assert.equal(b.data.fusionado, true);
      assert.equal(b.data.incidente.id, a.data.incidente.id);
      assert.equal(b.data.incidente.numeroReportes, 2);
      assert.equal(b.data.incidente.severidad, 4);
      assert.ok(b.data.incidente.indiceCriticidad > a.data.incidente.indiceCriticidad);
      assert.equal(
        b.data.incidente.metadata.codigo_expediente,
        a.data.incidente.metadata.codigo_expediente,
        "la fusión no debe perder el expediente"
      );
    });

    it("no fusiona a más de 50 m ni entre tipos distintos", async () => {
      const lat = BASE_LAT - 0.03;
      const a = await crearReporte({ gpsLat: lat });
      const lejos = await crearReporte({ gpsLat: lat + GRADOS_110M });
      const otroTipo = await crearReporte({ gpsLat: lat, tipoInfraestructura: "VIA" });

      assert.equal(lejos.status, 201);
      assert.notEqual(lejos.data.incidente.id, a.data.incidente.id);
      assert.equal(otroTipo.status, 201);
      assert.notEqual(otroTipo.data.incidente.id, a.data.incidente.id);
    });

    it("valida el cuerpo: tipo, coordenadas y foto", async () => {
      const malos = [
        { tipoInfraestructura: "OVNI" },
        { gpsLat: 123 },
        { fotoUrl: "no-es-una-foto" },
        { clientId: "no-uuid" }
      ];
      for (const extra of malos) {
        const { status } = await http("/api/incidentes", {
          method: "POST",
          body: {
            tipoInfraestructura: "PUENTE",
            gpsLat: BASE_LAT,
            gpsLon: BASE_LON,
            triajeDiagnostico: triajeBase(),
            ...extra
          }
        });
        assert.equal(status, 400, JSON.stringify(extra));
      }
    });

    it("sin triaje del cliente, el servidor triaja con la descripción", async () => {
      const { status, data } = await crearReporte({
        gpsLat: BASE_LAT - 0.04,
        triajeDiagnostico: undefined,
        descripcion: "Puente colapsado por la crecida"
      });
      assert.equal(status, 201);
      assert.equal(data.incidente.severidad, 5);
    });
  });

  describe("Coordinador", () => {
    it("PATCH /api/incidentes/:id/estado exige rol y valida el estado", async () => {
      const { data } = await crearReporte({ gpsLat: BASE_LAT - 0.05 });
      const ruta = `/api/incidentes/${data.incidente.id}/estado`;

      assert.equal((await http(ruta, { method: "PATCH", body: { estado: "EN_REPARACION" } })).status, 403);
      assert.equal((await http(ruta, { method: "PATCH", body: { estado: "INVENTADO" }, auth: true })).status, 400);

      const ok = await http(ruta, { method: "PATCH", body: { estado: "EN_REPARACION" }, auth: true });
      assert.equal(ok.status, 200);
      assert.equal(ok.data.estado, "EN_REPARACION");

      const noExiste = await http("/api/incidentes/no-existe/estado", {
        method: "PATCH",
        body: { estado: "RECUPERADO" },
        auth: true
      });
      assert.equal(noExiste.status, 404);
    });

    it("POST /api/planes valida contra la base y marca las obras como aprobadas", async () => {
      const a = await crearReporte({ gpsLat: BASE_LAT - 0.06, triajeDiagnostico: triajeBase({ costoEstimadoSoles: 30000 }) });
      const b = await crearReporte({ gpsLat: BASE_LAT - 0.07, triajeDiagnostico: triajeBase({ costoEstimadoSoles: 40000 }) });
      const ids = [a.data.incidente.id, b.data.incidente.id];

      assert.equal(
        (await http("/api/planes", { method: "POST", body: { presupuestoSoles: 100000, numCuadrillas: 2, obrasSeleccionadas: ids } })).status,
        403,
        "sin token"
      );

      const caro = await http("/api/planes", {
        method: "POST",
        auth: true,
        body: { presupuestoSoles: 50000, numCuadrillas: 2, obrasSeleccionadas: ids }
      });
      assert.equal(caro.status, 422, "70000 no cabe en 50000");

      const pocasCuadrillas = await http("/api/planes", {
        method: "POST",
        auth: true,
        body: { presupuestoSoles: 100000, numCuadrillas: 1, obrasSeleccionadas: ids }
      });
      assert.equal(pocasCuadrillas.status, 422, "2 cuadrillas no caben en 1");

      const inexistente = await http("/api/planes", {
        method: "POST",
        auth: true,
        body: { presupuestoSoles: 100000, numCuadrillas: 2, obrasSeleccionadas: [ids[0], "no-existe"] }
      });
      assert.equal(inexistente.status, 422);

      const ok = await http("/api/planes", {
        method: "POST",
        auth: true,
        body: { presupuestoSoles: 100000, numCuadrillas: 2, obrasSeleccionadas: ids }
      });
      assert.equal(ok.status, 201);
      planesCreados.add(ok.data.id);
      assert.equal(ok.data.poblacionBeneficiada, 1000);
      assert.equal(ok.data.obrasSeleccionadas.length, 2);

      for (const id of ids) {
        const d = await http(`/api/incidentes/${id}`);
        assert.equal(d.data.estado, "APROBADO_PLAN");
        assert.equal(d.data.cuadrilla_asignada_id, ok.data.id);
      }

      const lista = await http("/api/planes");
      assert.ok(lista.data.some((p) => p.id === ok.data.id));
    });
  });
});
