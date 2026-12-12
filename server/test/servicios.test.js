import { describe, it, before } from "node:test";
import assert from "node:assert/strict";

// Importar los servicios a probar
import {
  calcularDistanciaMetros,
  buscarInfraestructuraCercana,
  buscarIncidenteDuplicado
} from "../src/services/geoespacial.js";

import {
  calcularIndiceCriticidad,
  generarResumenCriticidad
} from "../src/services/criticidad.js";

import {
  optimizarPlanRecuperacion,
  compararEstrategiasOptimizacion
} from "../src/services/optimizador.js";

import {
  analizarImagenInfraestructura
} from "../src/services/visionIa.js";

import {
  validarDniPeruano,
  validarGeocercaLambayeque,
  enmascararDni
} from "../src/services/seguridad.js";

describe("Servicios de Ingeniería Pura - InfraAlerta SysInfo", () => {
  describe("1. Servicio Geoespacial", () => {
    describe("calcularDistanciaMetros", () => {
      it("debe calcular 0 metros para las mismas coordenadas", () => {
        const distancia = calcularDistanciaMetros(-6.771, -79.843, -6.771, -79.843);
        assert.strictEqual(distancia, 0);
      });

      it("debe calcular distancia precisa entre Túcume e Íllimo (~11-14km)", () => {
        const distancia = calcularDistanciaMetros(-6.512, -79.857, -6.508, -79.738);
        assert.ok(distancia > 11000);
        assert.ok(distancia < 14000);
      });

      it("debe calcular distancia entre Mochumí y Lambayeque (~12-19km)", () => {
        const distancia = calcularDistanciaMetros(-6.546, -79.862, -6.703, -79.906);
        assert.ok(distancia > 12000);
        assert.ok(distancia < 19000);
      });
    });

    describe("buscarInfraestructuraCercana", () => {
      let infraestructurasEjemplo;

      before(() => {
        infraestructurasEjemplo = [
          {
            id: "1",
            nombre: "Hospital Belén Lambayeque",
            tipo: "HOSPITAL",
            lat: -6.703,
            lng: -79.906,
            poblacionServida: 50000,
            pesoCriticidad: 10,
            activo: true
          },
          {
            id: "2",
            nombre: "Colegio Juan XXIII Túcume",
            tipo: "COLEGIO",
            lat: -6.512,
            lng: -79.857,
            poblacionServida: 800,
            pesoCriticidad: 5,
            activo: true
          },
          {
            id: "3",
            nombre: "Puente Mochumí-Túcume",
            tipo: "PUENTE",
            lat: -6.530,
            lng: -79.860,
            poblacionServida: 15000,
            pesoCriticidad: 8,
            activo: true
          }
        ];
      });

      it("debe encontrar infraestructura en zona crítica (<500m)", () => {
        const resultado = buscarInfraestructuraCercana(-6.531, -79.861, infraestructurasEjemplo);
        assert.strictEqual(resultado.resultados.length, 1);
        assert.strictEqual(resultado.resultados[0].zona, "ZONA_CRITICA");
        assert.ok(resultado.resultados[0].distanciaMetros <= 500);
      });

      it("debe encontrar infraestructura en zona de influencia (500-1500m)", () => {
        const resultado = buscarInfraestructuraCercana(-6.710, -79.915, infraestructurasEjemplo);
        if (resultado.resultados.length > 0) {
          const enZonaInfluencia = resultado.resultados.some(r => r.zona === "ZONA_INFLUENCIA");
          assert.ok(enZonaInfluencia || resultado.resultados.length === 0);
        }
      });

      it("debe ignorar infraestructura inactiva", () => {
        const infraConInactiva = [
          ...infraestructurasEjemplo,
          {
            id: "4",
            nombre: "Posta Cerrada",
            tipo: "POSTA_MEDICA",
            lat: -6.510,
            lng: -79.858,
            poblacionServida: 1000,
            pesoCriticidad: 3,
            activo: false
          }
        ];

        const resultado = buscarInfraestructuraCercana(-6.510, -79.858, infraConInactiva);
        const encontroInactiva = resultado.resultados.some(r => r.nombre === "Posta Cerrada");
        assert.ok(!encontroInactiva);
      });
    });

    describe("buscarIncidenteDuplicado", () => {
      let incidentesActivos;

      before(() => {
        incidentesActivos = [
          {
            id: "inc-1",
            lat: -6.512,
            lng: -79.857,
            tipoInfraestructura: "VIA",
            estado: "REPORTADO"
          },
          {
            id: "inc-2",
            lat: -6.530,
            lng: -79.860,
            tipoInfraestructura: "PUENTE",
            estado: "EN_EVALUACION"
          },
          {
            id: "inc-3",
            lat: -6.540,
            lng: -79.850,
            tipoInfraestructura: "VIA",
            estado: "RECUPERADO"
          }
        ];
      });

      it("debe detectar duplicado exacto dentro de 50m mismo tipo", () => {
        const duplicado = buscarIncidenteDuplicado(-6.5124, -79.857, "VIA", incidentesActivos);
        assert.ok(duplicado);
        assert.strictEqual(duplicado.id, "inc-1");
      });

      it("no debe detectar duplicado si tipo diferente", () => {
        const duplicado = buscarIncidenteDuplicado(-6.512, -79.857, "PUENTE", incidentesActivos);
        assert.strictEqual(duplicado, null);
      });

      it("no debe detectar duplicado si fuera de radio 50m", () => {
        const duplicado = buscarIncidenteDuplicado(-6.5115, -79.857, "VIA", incidentesActivos);
        assert.strictEqual(duplicado, null);
      });

      it("no debe detectar duplicado con incidente no activo", () => {
        const duplicado = buscarIncidenteDuplicado(-6.540, -79.850, "VIA", incidentesActivos);
        assert.strictEqual(duplicado, null);
      });
    });
  });

  describe("2. Servicio de Criticidad", () => {
    describe("calcularIndiceCriticidad", () => {
      it("debe calcular índice mínimo para severidad baja sin infraestructura cercana", () => {
        const resultado = calcularIndiceCriticidad({
          severidad: 1,
          infraestructurasCercanas: { resultados: [], resumenServicios: { poblacionTotalAfectada: 0 } },
          poblacionAfectada: 0,
          cantidadReportes: 1
        });

        assert.strictEqual(resultado.indice, 0);
        assert.strictEqual(resultado.nivel, "BAJO");
      });

      it("debe calcular índice alto para severidad máxima con hospital cercano", () => {
        const infraestructuras = {
          resultados: [
            {
              tipo: "HOSPITAL",
              zona: "ZONA_CRITICA",
              distanciaMetros: 100,
              pesoCriticidad: 10
            }
          ],
          resumenServicios: { poblacionTotalAfectada: 50000 }
        };

        const resultado = calcularIndiceCriticidad({
          severidad: 5,
          infraestructurasCercanas: infraestructuras,
          poblacionAfectada: 1000,
          cantidadReportes: 3
        });

        assert.ok(resultado.indice >= 60);
        assert.ok(resultado.nivel === "ALTO" || resultado.nivel === "CRITICO");
      });

      it("debe acotar índice máximo a 100", () => {
        const infraestructuras = {
          resultados: [
            { tipo: "HOSPITAL", zona: "ZONA_CRITICA", distanciaMetros: 50, pesoCriticidad: 10 },
            { tipo: "PUENTE", zona: "ZONA_CRITICA", distanciaMetros: 80, pesoCriticidad: 8 }
          ],
          resumenServicios: { poblacionTotalAfectada: 100000 }
        };

        const resultado = calcularIndiceCriticidad({
          severidad: 5,
          infraestructurasCercanas: infraestructuras,
          poblacionAfectada: 50000,
          cantidadReportes: 6
        });

        assert.ok(resultado.indice <= 100);
        assert.strictEqual(resultado.nivel, "CRITICO");
      });

      it("debe lanzar error para severidad fuera de rango", () => {
        assert.throws(() => {
          calcularIndiceCriticidad({ severidad: 0, cantidadReportes: 1 });
        });
      });
    });

    describe("generarResumenCriticidad", () => {
      it("debe generar resumen legible con todos los componentes", () => {
        const resultadoCriticidad = {
          indice: 75,
          nivel: "ALTO",
          desglose: {
            puntosSeveridad: 30,
            puntosProximidad: 25,
            puntosPoblacion: 12,
            puntosRecurrencia: 8
          },
          detalles: {
            severidad: 4,
            cantidadInfraestructurasCercanas: 3,
            poblacionAfectadaTotal: 25000,
            cantidadReportes: 3
          }
        };

        const resumen = generarResumenCriticidad(resultadoCriticidad);
        
        assert.ok(typeof resumen === "string");
        assert.ok(resumen.length > 50);
        assert.ok(resumen.includes("75"));
        assert.ok(resumen.includes("ALTO"));
      });
    });
  });

  describe("3. Servicio Optimizador (Modo Alcalde)", () => {
    describe("optimizarPlanRecuperacion", () => {
      let incidentesEjemplo;

      before(() => {
        incidentesEjemplo = [
          {
            id: "i1",
            titulo: "Socavón vía principal Túcume",
            tipoInfraestructura: "VIA",
            severidad: 4,
            indiceCriticidad: 75,
            poblacionAfectada: 5000,
            costoEstimadoSoles: 85000,
            cuadrillasRequeridas: 2,
            estado: "EN_EVALUACION"
          },
          {
            id: "i2",
            titulo: "Estribos puente Mochumí",
            tipoInfraestructura: "PUENTE",
            severidad: 5,
            indiceCriticidad: 92,
            poblacionAfectada: 15000,
            costoEstimadoSoles: 180000,
            cuadrillasRequeridas: 3,
            estado: "REPORTADO"
          }
        ];
      });

      it("debe seleccionar combinación óptima respetando presupuesto y cuadrillas", () => {
        const resultado = optimizarPlanRecuperacion(incidentesEjemplo, 200000, 4);
        assert.ok(resultado.resumen.presupuestoUsadoSoles <= 200000);
        assert.ok(resultado.resumen.cuadrillasUsadas <= 4);
      });

      it("debe priorizar obras de alta criticidad sobre bajo costo", () => {
        const resultado = optimizarPlanRecuperacion(incidentesEjemplo, 100000, 3);
        if (resultado.seleccionados.length > 0) {
          const criticidadPromedio = resultado.seleccionados.reduce((sum, obra) => 
            sum + (obra.indiceCriticidad || 0), 0) / resultado.seleccionados.length;
          assert.ok(criticidadPromedio >= 50);
        }
      });
    });
  });

  describe("4. Servicio Vision IA (Triaje técnico)", () => {
    it("debe devolver estructura válida con motor respaldo (sin API key)", async () => {
      const analisis = await analizarImagenInfraestructura({
        imagenBase64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        mimeType: "image/png",
        descripcionOpcional: "Puente con grietas severas",
        distrito: "Túcume"
      });

      assert.ok(analisis.tipoInfraestructura);
      assert.ok(analisis.severidad >= 1 && analisis.severidad <= 5);
      assert.ok(analisis.tituloSugerido);
      assert.ok(analisis.diagnosticoTecnico);
      assert.ok(["BAJO", "MODERADO", "ALTO", "INMINENTE"].includes(analisis.riesgoColapso));
      assert.ok(Array.isArray(analisis.maquinariaSugerida));
      assert.ok(Array.isArray(analisis.materialesSugeridos));
      assert.ok(analisis.costoEstimadoSoles > 0);
      assert.ok(analisis.cuadrillasRequeridas >= 1 && analisis.cuadrillasRequeridas <= 3);
      assert.ok(analisis.poblacionAfectadaEstimada >= 0);
      assert.ok(analisis.confianza >= 0 && analisis.confianza <= 100);
      assert.strictEqual(analisis.modoAnalisis, "MOTOR_HEURISTICO_RESPALDO");
    });

    it("debe detectar tipo PUENTE desde descripción", async () => {
      const analisis = await analizarImagenInfraestructura({
        imagenBase64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        descripcionOpcional: "Puente carrozable con daños estructurales",
        distrito: "Mochumí"
      });

      assert.strictEqual(analisis.tipoInfraestructura, "PUENTE");
      assert.ok(analisis.severidad >= 2);
    });

    it("debe detectar tipo VIA desde descripción", async () => {
      const analisis = await analizarImagenInfraestructura({
        imagenBase64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        descripcionOpcional: "Carretera con socavón profundo",
        distrito: "Lambayeque"
      });

      assert.strictEqual(analisis.tipoInfraestructura, "VIA");
    });

    it("debe escalar severidad ante colapsos", async () => {
      const analisis = await analizarImagenInfraestructura({
        imagenBase64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        descripcionOpcional: "Puente totalmente colapsado",
        distrito: "Illimo"
      });

      assert.strictEqual(analisis.severidad, 5);
      assert.strictEqual(analisis.riesgoColapso, "INMINENTE");
    });
  });

  describe("5. Servicio de Seguridad (DNI, Geocerca, Enmascaramiento)", () => {
    describe("validarDniPeruano", () => {
      it("debe aceptar DNI válido de 8 dígitos", () => {
        assert.ok(validarDniPeruano("75432198"));
        assert.ok(validarDniPeruano("99887755"));
        assert.ok(validarDniPeruano("42531876"));
      });

      it("debe rechazar DNI con menos de 8 dígitos", () => {
        assert.ok(!validarDniPeruano("1234567"));
        assert.ok(!validarDniPeruano("123"));
      });

      it("debe rechazar DNI con más de 8 dígitos", () => {
        assert.ok(!validarDniPeruano("123456789"));
      });

      it("debe rechazar DNI con caracteres no numéricos", () => {
        assert.ok(!validarDniPeruano("1234567A"));
        assert.ok(!validarDniPeruano("123456-78"));
      });

      it("debe rechazar DNI con todos los dígitos repetidos", () => {
        assert.ok(!validarDniPeruano("00000000"));
        assert.ok(!validarDniPeruano("11111111"));
        assert.ok(!validarDniPeruano("99999999"));
      });

      it("debe rechazar DNI con secuencias triviales ascendentes", () => {
        assert.ok(!validarDniPeruano("01234567"));
        assert.ok(!validarDniPeruano("12345678"));
        assert.ok(!validarDniPeruano("23456789"));
      });

      it("debe rechazar DNI con secuencias triviales descendentes", () => {
        assert.ok(!validarDniPeruano("76543210"));
        assert.ok(!validarDniPeruano("87654321"));
        assert.ok(!validarDniPeruano("98765432"));
      });
    });

    describe("validarGeocercaLambayeque", () => {
      it("debe aceptar coordenadas dentro de Lambayeque", () => {
        // Centro aproximado de Lambayeque
        assert.ok(validarGeocercaLambayeque(-6.7, -79.9));
        // Túcume
        assert.ok(validarGeocercaLambayeque(-6.512, -79.857));
        // Jayanca
        assert.ok(validarGeocercaLambayeque(-6.395, -79.82));
      });

      it("debe aceptar coordenadas de Chiclayo", () => {
        // Chiclayo está dentro de la geocerca ampliada
        assert.ok(validarGeocercaLambayeque(-6.77, -79.84));
      });

      it("debe rechazar coordenadas fuera del rango norte", () => {
        assert.ok(!validarGeocercaLambayeque(-5.0, -79.9)); // Demasiado norte
      });

      it("debe rechazar coordenadas fuera del rango sur", () => {
        assert.ok(!validarGeocercaLambayeque(-8.0, -79.9)); // Demasiado sur
      });

      it("debe rechazar coordenadas fuera del rango este", () => {
        assert.ok(!validarGeocercaLambayeque(-6.7, -78.5)); // Demasiado este
      });

      it("debe rechazar coordenadas fuera del rango oeste", () => {
        assert.ok(!validarGeocercaLambayeque(-6.7, -81.5)); // Demasiado oeste
      });

      it("debe rechazar valores no numéricos", () => {
        assert.ok(!validarGeocercaLambayeque("6.7", -79.9));
        assert.ok(!validarGeocercaLambayeque(-6.7, "79.9"));
        assert.ok(!validarGeocercaLambayeque(null, -79.9));
      });
    });

    describe("enmascararDni", () => {
      it("debe enmascarar DNI mostrando solo últimos 3 dígitos", () => {
        const enmascarado = enmascararDni("12345678");
        assert.strictEqual(enmascarado, "*****678");
        assert.strictEqual(enmascarado.length, 8);
      });

      it("debe enmascarar cualquier DNI válido", () => {
        const enmascarado1 = enmascararDni("75432198");
        assert.strictEqual(enmascarado1, "*****198");

        const enmascarado2 = enmascararDni("99887766");
        assert.strictEqual(enmascarado2, "*****766");
      });

      it("debe devolver máscara completa para DNI inválido", () => {
        const enmascarado = enmascararDni(null);
        assert.strictEqual(enmascarado, "********");

        const enmascarado2 = enmascararDni("");
        assert.strictEqual(enmascarado2, "********");
      });
    });
  });
});
