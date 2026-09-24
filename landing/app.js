/**
 * AgusSolve · Landing page
 * ---------------------------------------------------------------------------
 * 1. Estado de la cabecera al hacer scroll.
 * 2. Formulario de auditoría: validación accesible en cliente y alta del lead
 *    en Supabase (tabla `oportunidades`).
 *
 * Configuración: Vercel genera `config.js` en el build con
 * `window.AGUSSOLVE_CONFIG` (ver generate-config.js). Si no existe, se usan
 * las constantes de abajo. La ANON_KEY es pública por diseño: lo que protege
 * los datos es RLS (el rol `anon` solo puede insertar).
 */
(function () {
    'use strict';
  
    // -------------------------------------------------------------------------
    // 1. Cabecera
    // -------------------------------------------------------------------------
    var header = document.querySelector('.site-header');
  
    if (header) {
      var actualizarCabecera = function () {
        header.classList.toggle('is-scrolled', window.scrollY > 8);
      };
      actualizarCabecera();
      window.addEventListener('scroll', actualizarCabecera, { passive: true });
    }
  
    // -------------------------------------------------------------------------
    // 2. Formulario
    // -------------------------------------------------------------------------
    var form = document.getElementById('audit-form');
    if (!form) return;
  
    var CFG = window.AGUSSOLVE_CONFIG || {};
    var SUPABASE_URL = CFG.SUPABASE_URL || 'https://TU_PROYECTO.supabase.co';
    var SUPABASE_ANON_KEY = CFG.SUPABASE_ANON_KEY || 'TU_ANON_KEY_AQUI';
  
    var configurado =
      SUPABASE_URL.indexOf('TU_PROYECTO') === -1 &&
      SUPABASE_ANON_KEY !== 'TU_ANON_KEY_AQUI';
  
    var db = null;
  
    if (!configurado) {
      console.warn(
        '[AgusSolve] Supabase sin configurar. Define window.AGUSSOLVE_CONFIG en config.js ' +
          'o las constantes SUPABASE_URL y SUPABASE_ANON_KEY de app.js.'
      );
    } else if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      console.error('[AgusSolve] No se ha cargado supabase-js; el formulario no podrá enviarse.');
    } else {
      db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: false } // la landing no necesita sesión
      });
    }
  
    var byId = function (id) { return document.getElementById(id); };
  
    var btn = byId('submit-btn');
    var spinner = byId('submit-spinner');
    var btnLabel = byId('submit-label');
    var btnArrow = byId('submit-arrow');
    var okBox = byId('form-feedback');
    var errBox = byId('form-error');
    var errText = byId('form-error-text');
    var honeypot = byId('website');
  
    var reduceMotion =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  
    // Los límites replican los CHECK de la tabla `oportunidades` en Postgres,
    // que es donde vive la validación definitiva.
    var EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  
    var campos = {
      nombre: {
        el: byId('full-name'),
        validar: function (v) {
          return v.length >= 2 && v.length <= 120 ? null : 'Indica tu nombre completo.';
        }
      },
      empresa: {
        el: byId('company'),
        validar: function (v) {
          return v.length >= 2 && v.length <= 160 ? null : 'Indica el nombre de tu empresa.';
        }
      },
      email: {
        el: byId('email'),
        validar: function (v) {
          return EMAIL_RE.test(v) ? null : 'Revisa el formato del email corporativo.';
        }
      },
      telefono: {
        el: byId('phone'),
        validar: function (v) {
          return v.length <= 30 ? null : 'El teléfono no puede superar los 30 caracteres.';
        }
      },
      mensaje: {
        el: byId('details'),
        validar: function (v) {
          return v.length <= 4000 ? null : 'El mensaje no puede superar los 4000 caracteres.';
        }
      }
    };
  
    // --- Helpers de UI -------------------------------------------------------
  
    function mostrar(el) { el.classList.add('is-visible'); }
    function ocultar(el) { el.classList.remove('is-visible'); }
  
    function setLoading(cargando) {
      btn.disabled = cargando;
      btn.setAttribute('aria-busy', cargando ? 'true' : 'false');
      btnLabel.textContent = cargando ? 'Enviando solicitud…' : 'Solicitar auditoría gratuita';
      spinner.classList.toggle('hidden', !cargando);
      btnArrow.classList.toggle('hidden', cargando);
    }
  
    function fallo(mensaje) {
      errText.textContent = mensaje;
      mostrar(errBox);
    }
  
    function marcarInvalido(campo, mensaje) {
      var el = campo.el;
      var contenedor = el.closest('.field');
      var errorEl = byId(el.id + '-error');
  
      el.setAttribute('aria-invalid', 'true');
      if (errorEl) {
        errorEl.textContent = mensaje;
        el.setAttribute('aria-describedby', errorEl.id);
      }
      if (contenedor) contenedor.classList.add('is-invalid');
    }
  
    function limpiarInvalido(campo) {
      var el = campo.el;
      var contenedor = el.closest('.field');
      var errorEl = byId(el.id + '-error');
  
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-describedby');
      if (errorEl) errorEl.textContent = '';
      if (contenedor) contenedor.classList.remove('is-invalid');
    }
  
    function validarCampo(clave) {
      var campo = campos[clave];
      var mensaje = campo.validar(campo.el.value.trim());
      if (mensaje) {
        marcarInvalido(campo, mensaje);
      } else {
        limpiarInvalido(campo);
      }
      return !mensaje;
    }
  
    // Validación progresiva: al salir del campo la primera vez y, si quedó
    // marcado como inválido, en cada pulsación hasta que se corrija.
    Object.keys(campos).forEach(function (clave) {
      var el = campos[clave].el;
      if (!el) return;
  
      el.addEventListener('blur', function () {
        if (el.value.trim() !== '' || el.hasAttribute('required')) validarCampo(clave);
      });
  
      el.addEventListener('input', function () {
        if (el.getAttribute('aria-invalid') === 'true') validarCampo(clave);
      });
    });
  
    // --- Envío ---------------------------------------------------------------
  
    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      ocultar(okBox);
      ocultar(errBox);
  
      var primerInvalido = null;
      Object.keys(campos).forEach(function (clave) {
        if (!validarCampo(clave) && !primerInvalido) primerInvalido = campos[clave].el;
      });
  
      if (primerInvalido) {
        primerInvalido.focus();
        return;
      }
  
      // Un bot ha rellenado el campo trampa: simulamos éxito sin tocar la base de datos.
      if (honeypot && honeypot.value) {
        form.reset();
        mostrar(okBox);
        return;
      }
  
      if (!db) {
        fallo('El formulario no está disponible en este momento. Inténtalo de nuevo más tarde.');
        return;
      }
  
      var datos = {
        nombre: campos.nombre.el.value.trim(),
        empresa: campos.empresa.el.value.trim(),
        email: campos.email.el.value.trim().toLowerCase(),
        telefono: campos.telefono.el.value.trim() || null,
        mensaje: campos.mensaje.el.value.trim() || null,
        estado: 'nuevo_lead' // exigido por la policy de INSERT
      };
  
      setLoading(true);
  
      try {
        // Sin .select(): el rol `anon` tiene INSERT pero no SELECT,
        // así que pedir la fila de vuelta provocaría un error de RLS.
        var res = await db.from('oportunidades').insert(datos);
  
        if (res.error) {
          console.error('[AgusSolve] Error de Supabase:', res.error);
          fallo('No hemos podido registrar tu solicitud. Inténtalo de nuevo en unos segundos.');
          return;
        }
  
        form.reset();
        mostrar(okBox);
        okBox.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      } catch (e) {
        console.error('[AgusSolve] Fallo de red:', e);
        fallo('No hay conexión con el servidor. Comprueba tu red e inténtalo de nuevo.');
      } finally {
        setLoading(false);
      }
    });
  })();
  