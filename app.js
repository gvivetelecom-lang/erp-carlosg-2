/**
 * app.js
 * Sistema de Gestión Comercial — Carlos Gomes
 *
 * FASE 1 · BASE — según sección 19 de la especificación funcional.
 * Incluye: login, layout general (sidebar + topbar), menú completo del
 * sistema, módulo de Seguridad (Usuarios + alta de nuevas cuentas),
 * Configuración (Empresa y sucursales, con logo) y los maestros de
 * Stock: Marcas, Líneas, Categorías, Depósitos (patrón MaestroCRUD) y
 * Productos (ficha con selects a Marca/Línea/Categoría). Falta el
 * módulo de Movimientos de stock para completar Fase 2.
 *
 * Los módulos que todavía no se ejecutan (Facturación electrónica,
 * Tienda Online, Contabilidad) se muestran en el menú pero con pantalla
 * de "módulo no activado" — así el modelo de datos se puede ir
 * diseñando sin construir su lógica operativa todavía.
 *
 * Sin build: React 18 + Babel Standalone. Ver index.html para el orden
 * de carga de scripts.
 */

const { useState, useEffect, useMemo, useCallback } = React;

/**
 * Redimensiona una imagen (PNG/JPG) en el navegador y la devuelve como
 * data URL en base64, lista para guardar directo en un documento de
 * Firestore. No sube nada a ningún servidor: todo pasa en el cliente.
 * Se limita el tamaño máximo (220px de lado mayor) para que el logo
 * entre cómodo dentro del límite de 1 MiB por documento de Firestore.
 */
function redimensionarImagenADataUrl(file, maxSize = 220, formato = "image/png", calidad = 0.92) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("El archivo tiene que ser una imagen (PNG o JPG)."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("El archivo no es una imagen válida."));
      img.onload = () => {
        let { width, height } = img;
        if (width > height) {
          if (width > maxSize) { height = Math.round(height * (maxSize / width)); width = maxSize; }
        } else if (height > maxSize) {
          width = Math.round(width * (maxSize / height));
          height = maxSize;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (formato === "image/jpeg") {
          // JPEG no soporta transparencia: fondo blanco para que no quede negro.
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, width, height);
        } else {
          ctx.clearRect(0, 0, width, height);
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL(formato, calidad));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ------------------------------------------------------------------ */
/* Estructura del menú (orden = flujo de información, sección 3)       */
/* ------------------------------------------------------------------ */

const MENU = [
  { key: "inicio", label: "Inicio", icon: "IN" },
  {
    key: "stock", label: "Stock", icon: "ST",
    children: [
      { key: "marcas", label: "Marcas" },
      { key: "lineas", label: "Líneas" },
      { key: "categorias", label: "Categorías" },
      { key: "productos", label: "Productos" },
      { key: "depositos", label: "Depósitos" },
      { key: "traslados", label: "Traslado de mercadería" },
      { key: "salidas", label: "Salidas (obsequios y probadores)" },
      { key: "inventario", label: "Toma de inventario" },
      { key: "movimientos", label: "Movimientos de stock" },
    ],
  },
  {
    key: "compras", label: "Compras", icon: "CO",
    children: [
      { key: "proveedores", label: "Proveedores" },
      { key: "ordenes-compra", label: "Órdenes de compra" },
      { key: "recepcion", label: "Recepción de mercadería" },
    ],
  },
  {
    key: "finanzas", label: "Finanzas", icon: "FI",
    children: [
      { key: "bancos", label: "Bancos" },
      { key: "cuentas-cobrar", label: "Cuentas a cobrar" },
      { key: "pagos", label: "Pagos a proveedores" },
    ],
  },
  {
    key: "facturacion", label: "Facturación / POS", icon: "FA",
    children: [
      { key: "pos", label: "Punto de venta" },
      { key: "ventas", label: "Ventas" },
      { key: "devoluciones", label: "Devoluciones" },
      { key: "clientes", label: "Clientes" },
      { key: "cajas", label: "Cajas", soon: true },
      { key: "vendedores", label: "Vendedores" },
    ],
  },
  {
    key: "online", label: "Tienda Online", icon: "TO", notActivated: true,
    children: [
      { key: "pedidos-online", label: "Pedidos" },
      { key: "productos-web", label: "Productos publicados" },
    ],
  },
  {
    key: "contabilidad", label: "Contabilidad", icon: "CT", notActivated: true,
    children: [
      { key: "cuentas-contables", label: "Cuentas contables" },
      { key: "comprobantes", label: "Comprobantes / Timbrados" },
    ],
  },
  {
    key: "informes", label: "Informes", icon: "IF",
    children: [
      { key: "informe-ventas", label: "Ventas" },
      { key: "informe-stock", label: "Stock" },
      { key: "informe-compras", label: "Compras" },
    ],
  },
  {
    key: "seguridad", label: "Seguridad", icon: "SE",
    children: [
      { key: "usuarios", label: "Usuarios" },
      { key: "configuracion", label: "Empresa y sucursales" },
      { key: "precios", label: "Política de precios" },
      { key: "roles", label: "Roles y permisos" },
    ],
  },
];

const ALL_PAGE_LABELS = MENU.flatMap((m) =>
  (m.children || [{ key: m.key, label: m.label }]).map((c) => ({
    ...c, moduleKey: m.key, moduleLabel: m.label,
  }))
);

/* ------------------------------------------------------------------ */
/* Login                                                                */
/* ------------------------------------------------------------------ */

function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [empresaNombre, setEmpresaNombre] = useState("");
  const [logoDataUrl, setLogoDataUrl] = useState("");

  useEffect(() => {
    const unsub = db.collection("configuracion").doc("general").onSnapshot(
      (doc) => {
        if (doc.exists) {
          setEmpresaNombre(doc.data().empresaNombre || "");
          setLogoDataUrl(doc.data().logoDataUrl || "");
        }
      },
      () => {} // sin problema si todavía no hay nada configurado
    );
    return () => unsub();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await auth.signInWithEmailAndPassword(email.trim(), password);
    } catch (err) {
      setError(traduceErrorAuth(err.code));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-screen">
      <form className="login-card" onSubmit={handleSubmit}>
        {logoDataUrl ? (
          <img className="login-logo" src={logoDataUrl} alt={empresaNombre || "Logo de la empresa"} />
        ) : null}
        <div className="login-brand">{empresaNombre || "Carlos Gomes"}</div>
        <div className="login-sub">Sistema de gestión comercial</div>

        {error ? <div className="form-error">{error}</div> : null}

        <div className="field">
          <label htmlFor="email">Correo electrónico</label>
          <input
            id="email" type="email" autoComplete="username" required
            value={email} onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="password">Contraseña</label>
          <input
            id="password" type="password" autoComplete="current-password" required
            value={password} onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <button className="btn btn-primary" type="submit" disabled={loading}>
          {loading ? "Ingresando..." : "Ingresar"}
        </button>
      </form>
    </div>
  );
}

function traduceErrorAuth(code) {
  const map = {
    "auth/invalid-email": "El correo electrónico no es válido.",
    "auth/user-disabled": "Este usuario está deshabilitado.",
    "auth/user-not-found": "No existe una cuenta con ese correo.",
    "auth/wrong-password": "Contraseña incorrecta.",
    "auth/invalid-credential": "Correo o contraseña incorrectos.",
    "auth/too-many-requests": "Demasiados intentos. Probá de nuevo en unos minutos.",
  };
  return map[code] || "No se pudo iniciar sesión. Intentá nuevamente.";
}

/* ------------------------------------------------------------------ */
/* Sidebar                                                              */
/* ------------------------------------------------------------------ */

function Sidebar({ collapsed, onToggle, activeModule, activePage, onNavigate, role, empresaNombre, logoDataUrl, onCloseMobile }) {
  const [search, setSearch] = useState("");

  const filteredMenu = useMemo(() => {
    if (!search.trim()) return MENU;
    const q = search.trim().toLowerCase();
    return MENU
      .map((m) => {
        const children = (m.children || []).filter((c) => c.label.toLowerCase().includes(q));
        const selfMatches = m.label.toLowerCase().includes(q);
        if (selfMatches || children.length) return { ...m, children: children.length ? children : m.children };
        return null;
      })
      .filter(Boolean);
  }, [search]);

  const handleNavigate = (moduleKey, pageKey) => {
    onNavigate(moduleKey, pageKey);
    if (onCloseMobile) onCloseMobile();
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <div className="sidebar-logo">
          {logoDataUrl ? (
            <img className="sidebar-logo-img" src={logoDataUrl} alt={empresaNombre || "Logo"} />
          ) : (
            empresaNombre || "Carlos Gomes"
          )}
        </div>
        <button className="sidebar-toggle" onClick={onToggle} title="Colapsar menú" aria-label="Colapsar menú">
          {collapsed ? "»" : "«"}
        </button>
        <button className="sidebar-close" onClick={onCloseMobile} title="Cerrar menú" aria-label="Cerrar menú">
          ×
        </button>
      </div>

      <div className="sidebar-search">
        <input
          placeholder="Buscar página..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <nav className="sidebar-nav">
        {filteredMenu.map((m) => {
          if (!hasModuleAccess(role, m.key)) return null;
          const isActiveModule = activeModule === m.key;
          if (!m.children) {
            return (
              <button
                key={m.key}
                className={"sidebar-link" + (isActiveModule ? " active" : "")}
                onClick={() => handleNavigate(m.key, null)}
              >
                <span className="dot" />
                <span className="label">{m.label}</span>
              </button>
            );
          }
          return (
            <div key={m.key}>
              <div className="sidebar-group-label">
                {m.label}{m.notActivated ? " · no activado" : ""}
              </div>
              {m.children.map((c) => (
                <button
                  key={c.key}
                  className={"sidebar-link" + (isActiveModule && activePage === c.key ? " active" : "")}
                  onClick={() => handleNavigate(m.key, c.key)}
                >
                  <span className="dot" />
                  <span className="label">{c.label}</span>
                  {c.soon || m.notActivated ? <span className="badge-soon">pronto</span> : null}
                </button>
              ))}
            </div>
          );
        })}
      </nav>

      <div className="version-tag">v{typeof APP_VERSION !== "undefined" ? APP_VERSION : "0.1.0"}</div>
    </aside>
  );
}

/* ------------------------------------------------------------------ */
/* Topbar                                                               */
/* ------------------------------------------------------------------ */

function Topbar({ userDoc, firebaseUser, onLogout, empresaNombre, sucursalNombre, onOpenMobileNav }) {
  const initials = (userDoc?.nombre || firebaseUser.email || "?").slice(0, 2).toUpperCase();
  return (
    <header className="topbar">
      <button className="mobile-menu-btn" onClick={onOpenMobileNav} aria-label="Abrir menú">
        ☰
      </button>
      <div className="topbar-context">
        <span>Empresa:</span> <strong>{empresaNombre || "—"}</strong>
        <span>·</span>
        <span>Sucursal:</span> <strong>{sucursalNombre || "—"}</strong>
      </div>
      <div className="topbar-user">
        <div className="user-chip">
          <div className="user-avatar">{initials}</div>
          <div>
            <div style={{ fontWeight: 600 }}>{userDoc?.nombre || firebaseUser.email}</div>
            <div style={{ fontSize: 11.5, color: "var(--color-text-soft)" }}>
              {userDoc?.rol ? userDoc.rol : "sin rol asignado"}
            </div>
          </div>
        </div>
        <button className="link-quiet" onClick={onLogout}>Cerrar sesión</button>
      </div>
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* Dashboard (Inicio) — datos reales en tiempo real                     */
/* ------------------------------------------------------------------ */

const UMBRAL_STOCK_BAJO = 5; // unidades; por debajo (o igual) se considera "stock bajo"

function Dashboard() {
  const [ventas, setVentas] = useState(null);       // null = cargando, false = sin permiso
  const [productos, setProductos] = useState(null);
  const [clientes, setClientes] = useState(null);
  const [porPagar, setPorPagar] = useState(null);

  const ahora = new Date();
  const inicioHoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
  const inicio7 = new Date(inicioHoy); inicio7.setDate(inicio7.getDate() - 6);
  const desde = inicio7 < inicioMes ? inicio7 : inicioMes;

  useEffect(() => {
    const unsub = db.collection("ventas")
      .where("fecha", ">=", firebase.firestore.Timestamp.fromDate(desde))
      .orderBy("fecha", "desc")
      .onSnapshot(
        (snap) => setVentas(snap.docs.map((d) => d.data())),
        (err) => { console.warn("Dashboard ventas:", err.code); setVentas(false); }
      );
    return () => unsub();
  }, [desde.getTime()]);

  useEffect(() => {
    const u1 = db.collection("productos").onSnapshot(
      (snap) => setProductos(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => { console.warn(err.code); setProductos(false); }
    );
    const u2 = db.collection("clientes").onSnapshot(
      (snap) => setClientes(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => { console.warn(err.code); setClientes(false); }
    );
    const u3 = db.collection("recepciones").where("condicion", "==", "credito").onSnapshot(
      (snap) => setPorPagar(snap.docs.map((d) => d.data()).filter((r) => (r.saldoPendiente || 0) > 0)),
      (err) => { console.warn(err.code); setPorPagar(false); }
    );
    return () => { u1(); u2(); u3(); };
  }, []);

  const fechaDe = (v) => (v.fecha && v.fecha.toDate ? v.fecha.toDate() : null);
  const validas = Array.isArray(ventas) ? ventas.filter((v) => v.estado === "emitida" && fechaDe(v)) : [];
  const delMes = validas.filter((v) => fechaDe(v) >= inicioMes);
  const deHoy = validas.filter((v) => fechaDe(v) >= inicioHoy);
  const suma = (arr) => arr.reduce((a, v) => a + (v.total || 0), 0);

  // Últimos 7 días
  const dias = [];
  for (let i = 6; i >= 0; i--) {
    const d0 = new Date(inicioHoy); d0.setDate(d0.getDate() - i);
    const d1 = new Date(d0); d1.setDate(d1.getDate() + 1);
    const delDia = validas.filter((v) => fechaDe(v) >= d0 && fechaDe(v) < d1);
    dias.push({
      etiqueta: `${String(d0.getDate()).padStart(2, "0")}/${String(d0.getMonth() + 1).padStart(2, "0")}`,
      total: suma(delDia), cantidad: delDia.length,
    });
  }
  const maxDia = Math.max(...dias.map((d) => d.total), 1);

  // Top 5 productos del mes (por monto)
  const acum = {};
  delMes.forEach((v) => (v.items || []).forEach((it) => {
    const a = acum[it.productoId] || (acum[it.productoId] = { nombre: it.nombreProducto, cantidad: 0, monto: 0 });
    a.cantidad += it.cantidad; a.monto += it.subtotal;
  }));
  const top = Object.values(acum).sort((a, b) => b.monto - a.monto).slice(0, 5);

  // Stock bajo: solo productos que alguna vez tuvieron stock cargado
  const conStock = Array.isArray(productos) ? productos.filter((p) => p.activo !== false && typeof p.stockTotal === "number") : [];
  const bajos = conStock.filter((p) => p.stockTotal <= UMBRAL_STOCK_BAJO).sort((a, b) => a.stockTotal - b.stockTotal);
  const agotados = bajos.filter((p) => p.stockTotal <= 0).length;

  const deudores = Array.isArray(clientes) ? clientes.filter((c) => (c.saldoPendiente || 0) > 0) : [];
  const totalCobrar = deudores.reduce((a, c) => a + c.saldoPendiente, 0);

  const val = (dato, f) => (dato === null ? "..." : dato === false ? "—" : f());

  const kpis = [
    { label: "Ventas del día", value: val(ventas, () => formatoGs(suma(deHoy))), sub: val(ventas, () => `${deHoy.length} ventas`) },
    { label: "Ventas del mes", value: val(ventas, () => formatoGs(suma(delMes))), sub: val(ventas, () => `${delMes.length} ventas`) },
    { label: "Ticket promedio (mes)", value: val(ventas, () => formatoGs(delMes.length ? suma(delMes) / delMes.length : 0)), sub: "" },
    { label: "Productos con stock bajo", value: val(productos, () => String(bajos.length)), sub: val(productos, () => `${agotados} agotados · umbral ${UMBRAL_STOCK_BAJO} u.`) },
    { label: "Cuentas a cobrar", value: val(clientes, () => formatoGs(totalCobrar)), sub: val(clientes, () => `${deudores.length} clientes`) },
    {
      label: "Cuentas a pagar",
      value: val(porPagar, () => formatoGs(porPagar.reduce((a, r) => a + r.saldoPendiente, 0))),
      sub: val(porPagar, () => {
        const hoyIso = new Date().toISOString().slice(0, 10);
        const venc = porPagar.filter((r) => r.fechaVencimiento && r.fechaVencimiento < hoyIso).length;
        return `${porPagar.length} facturas${venc ? ` · ${venc} vencidas` : ""}`;
      }),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Inicio</h1>
          <p>Visión ejecutiva del negocio, en tiempo real. Las ventas anuladas no se cuentan.</p>
        </div>
      </div>

      <div className="kpi-grid">
        {kpis.map((k) => (
          <div className="kpi-card" key={k.label}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value small">{k.value}</div>
            {k.sub ? <div className="kpi-sub">{k.sub}</div> : null}
          </div>
        ))}
      </div>

      {ventas === false ? (
        <div className="card"><div className="card-body" style={{ fontSize: 13, color: "var(--color-text-soft)" }}>
          Tu rol no tiene acceso a las ventas, por eso esos indicadores no se muestran.
        </div></div>
      ) : (
        <div className="dash-grid">
          <div className="card">
            <div className="card-header"><h3>Ventas de los últimos 7 días</h3></div>
            <div className="card-body">
              <div className="dash-bars">
                {dias.map((d) => (
                  <div className="dash-bar-col" key={d.etiqueta} title={`${d.etiqueta}: ${formatoGs(d.total)} (${d.cantidad} ventas)`}>
                    <div className="dash-bar-valor">{d.total > 0 ? Math.round(d.total / 1000).toLocaleString("es-PY") + "k" : ""}</div>
                    <div className="dash-bar" style={{ height: Math.max((d.total / maxDia) * 100, d.total > 0 ? 4 : 0) + "px" }} />
                    <div className="dash-bar-etq">{d.etiqueta}</div>
                  </div>
                ))}
              </div>
              <p style={{ fontSize: 11.5, color: "var(--color-text-soft)", margin: "8px 0 0" }}>Montos en miles de guaraníes.</p>
            </div>
          </div>

          <div className="card">
            <div className="card-header"><h3>Más vendidos del mes</h3></div>
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Producto</th><th>Cant.</th><th>Monto</th></tr></thead>
                <tbody>
                  {ventas === null ? (
                    <tr><td colSpan={3}>Cargando...</td></tr>
                  ) : top.length === 0 ? (
                    <tr><td colSpan={3} style={{ color: "var(--color-text-soft)" }}>Todavía no hay ventas este mes.</td></tr>
                  ) : top.map((t) => (
                    <tr key={t.nombre}><td>{t.nombre}</td><td>{t.cantidad}</td><td>{formatoGs(t.monto)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header"><h3>Stock bajo o agotado</h3></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Código</th><th>Producto</th><th>Stock total</th></tr></thead>
            <tbody>
              {productos === null ? (
                <tr><td colSpan={3}>Cargando...</td></tr>
              ) : bajos.length === 0 ? (
                <tr><td colSpan={3} style={{ color: "var(--color-text-soft)" }}>Ningún producto con stock cargado está por debajo del umbral.</td></tr>
              ) : bajos.slice(0, 10).map((p) => (
                <tr key={p.id}>
                  <td>{p.codigoInterno}</td><td>{p.nombre}</td>
                  <td>{p.stockTotal <= 0 ? <span className="oc-estado oc-anulada">Agotado</span> : p.stockTotal}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {bajos.length > 10 ? <div className="card-body" style={{ fontSize: 12, color: "var(--color-text-soft)" }}>Mostrando 10 de {bajos.length}.</div> : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Módulo no activado (Online, Contabilidad, Facturación electrónica)   */
/* ------------------------------------------------------------------ */

function ModuloNoActivado({ label }) {
  return (
    <div className="empty-state">
      <h3>{label} · módulo no activado</h3>
      <p>
        Por decisión del negocio, este módulo todavía no se ejecuta. El
        modelo de datos se está dejando preparado en Firestore para que,
        cuando se decida activarlo, no haga falta migrar información ya
        cargada en Stock, Compras o Finanzas.
      </p>
      <span className="tag-soon">Activación pendiente de decisión</span>
    </div>
  );
}

function ModuloEnConstruccion({ label, moduleLabel }) {
  return (
    <div className="empty-state">
      <h3>{label}</h3>
      <p>
        Esta página de {moduleLabel} todavía no fue construida en esta
        entrega. Se irá completando siguiendo el orden de fases del
        documento de especificación.
      </p>
      <span className="tag-soon">Próxima entrega</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Patrón de maestro CRUD — usado por Marcas.                          */
/* Para replicarlo en otro maestro (Líneas, Categorías, Colores...):    */
/*   1. Cambiar `collectionName`.                                       */
/*   2. Cambiar `fields` (lista de campos del formulario).              */
/*   3. Listo — la tabla, el alta, la edición y la baja lógica ya        */
/*      funcionan igual.                                                */
/* ------------------------------------------------------------------ */

function MaestroCRUD({ collectionName, title, description, fields }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // null = cerrado, {} = nuevo, {...} = edición
  const [toast, setToast] = useState("");

  useEffect(() => {
    const unsub = db.collection(collectionName)
      .orderBy("nombre")
      .onSnapshot(
        (snap) => {
          setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
          setLoading(false);
        },
        (err) => {
          console.error(err);
          setLoading(false);
        }
      );
    return () => unsub();
  }, [collectionName]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2400);
  };

  const handleSave = async (data) => {
    try {
      const { id, ...rest } = data;
      if (id) {
        await db.collection(collectionName).doc(id).update({
          ...rest,
          actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
        });
        showToast("Cambios guardados.");
      } else {
        await db.collection(collectionName).add({
          ...rest,
          activo: rest.activo !== undefined ? rest.activo : true,
          creadoEn: firebase.firestore.FieldValue.serverTimestamp(),
        });
        showToast("Registro creado.");
      }
      setEditing(null);
    } catch (err) {
      console.error(err);
      showToast("No se pudo guardar. Revisá los permisos.");
    }
  };

  const toggleActivo = async (item) => {
    try {
      await db.collection(collectionName).doc(item.id).update({ activo: !item.activo });
    } catch (err) {
      console.error(err);
      showToast("No se pudo cambiar el estado.");
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        <button className="btn btn-primary" style={{ width: "auto" }} onClick={() => setEditing({})}>
          + Nuevo
        </button>
      </div>

      <div className="card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                {fields.map((f) => <th key={f.name}>{f.label}</th>)}
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={fields.length + 2}>Cargando...</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={fields.length + 2} style={{ color: "var(--color-text-soft)" }}>
                  Todavía no hay registros. Usá "+ Nuevo" para crear el primero.
                </td></tr>
              ) : items.map((item) => (
                <tr key={item.id}>
                  {fields.map((f) => <td key={f.name}>{f.options ? (f.options[item[f.name] || f.default] || "") : item[f.name]}</td>)}
                  <td>
                    <span className={"status-pill " + (item.activo ? "active" : "inactive")}>
                      {item.activo ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button className="icon-btn" onClick={() => setEditing(item)}>Editar</button>
                      <button className="icon-btn" onClick={() => toggleActivo(item)}>
                        {item.activo ? "Desactivar" : "Activar"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing !== null ? (
        <MaestroFormModal
          fields={fields}
          initial={editing}
          onClose={() => setEditing(null)}
          onSave={handleSave}
        />
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

function MaestroFormModal({ fields, initial, onClose, onSave }) {
  const [form, setForm] = useState(() => {
    const base = {};
    fields.forEach((f) => { base[f.name] = initial[f.name] ?? (f.default !== undefined ? f.default : ""); });
    return { ...base, id: initial.id };
  });
  const [saving, setSaving] = useState(false);

  const handleChange = (name, value) => setForm((f) => ({ ...f, [name]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    await onSave(form);
    setSaving(false);
  };

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal">
        <form onSubmit={handleSubmit}>
          <div className="modal-header">
            <h3>{initial.id ? "Editar registro" : "Nuevo registro"}</h3>
            <button type="button" className="modal-close" onClick={onClose}>×</button>
          </div>
          <div className="modal-body">
            {fields.map((f) => (
              <div className="field" key={f.name}>
                <label>{f.label}</label>
                {f.options ? (
                  <select required={f.required} value={form[f.name]} onChange={(e) => handleChange(f.name, e.target.value)}>
                    {Object.entries(f.options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                ) : (
                  <input
                    required={f.required}
                    type={f.type || "text"}
                    {...(f.type === "number" ? { min: "0", max: "100", step: "0.1" } : {})}
                    value={form[f.name]}
                    onChange={(e) => handleChange(f.name, e.target.value)}
                  />
                )}
              </div>
            ))}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" style={{ width: "auto" }} disabled={saving}>
              {saving ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Política de precios (v0.22.0)                                        */
/* precio = costo (IVA incluido) × (1 + gastos fijos) × (1 + margen del  */
/* tipo de cliente). El costo de compra ya incluye el IVA, por lo que   */
/* el precio de venta también lo incluye. Se puede ajustar a mano cada precio; eso solo  */
/* cambia el margen efectivo de ese tipo de cliente, nunca los gastos   */
/* fijos.                                                               */
/* ------------------------------------------------------------------ */

const TIPOS_CLIENTE = { final: "Cliente final", revMinorista: "Revendedor minorista", revMayorista: "Revendedor mayorista" };
const CLAVES_PRECIO = ["final", "revMinorista", "revMayorista"];

const PARAMS_PRECIOS_DEFAULT = {
  gastosFijosPct: 15,
  margenes: { final: 30, revMinorista: 25, revMayorista: 20 },
  cantidadMinima: { revMinorista: 3, revMayorista: 12 },
};

function mezclarParamsPrecios(d) {
  const n = (v, def) => (v === undefined || v === null || v === "" || isNaN(Number(v)) ? def : Number(v));
  const x = d || {};
  const D = PARAMS_PRECIOS_DEFAULT;
  return {
    gastosFijosPct: n(x.gastosFijosPct, D.gastosFijosPct),
    margenes: {
      final: n(x.margenes && x.margenes.final, D.margenes.final),
      revMinorista: n(x.margenes && x.margenes.revMinorista, D.margenes.revMinorista),
      revMayorista: n(x.margenes && x.margenes.revMayorista, D.margenes.revMayorista),
    },
    cantidadMinima: {
      revMinorista: n(x.cantidadMinima && x.cantidadMinima.revMinorista, D.cantidadMinima.revMinorista),
      revMayorista: n(x.cantidadMinima && x.cantidadMinima.revMayorista, D.cantidadMinima.revMayorista),
    },
  };
}

function useParametrosPrecios() {
  const [params, setParams] = useState(mezclarParamsPrecios(null));
  const [cargado, setCargado] = useState(false);
  useEffect(() => {
    const unsub = db.collection("parametros").doc("precios").onSnapshot(
      (snap) => { setParams(mezclarParamsPrecios(snap.exists ? snap.data() : null)); setCargado(true); },
      (err) => { console.error(err); setCargado(true); }
    );
    return () => unsub();
  }, []);
  return { params, cargado };
}

/** Costo sobre el que se calcula cada tipo de cliente (v0.29.0): el cliente final parte del costo con IVA
 *  (su precio lleva IVA); los revendedores parten del costo sin IVA (solo gastos fijos + su margen). */
function costoBasePrecio(clave, costo, tasaIva) {
  const c = Number(costo);
  if (clave === "final") return c;
  return c / (1 + (Number(tasaIva) || 0) / 100);
}

/** Precios automáticos (redondeados a Gs. enteros) a partir del costo de compra, que ya incluye el IVA.
 *  Cliente final: con IVA. Revendedores: sin IVA. */
function calcularPreciosAuto(costo, tasaIva, params) {
  const c = Number(costo);
  if (!(c > 0)) return null;
  const out = {};
  CLAVES_PRECIO.forEach((k) => {
    out[k] = Math.round(costoBasePrecio(k, c, tasaIva) * (1 + params.gastosFijosPct / 100) * (1 + params.margenes[k] / 100));
  });
  return out;
}

/** Margen (%) que tiene en realidad un precio, sobre su costo base (con IVA para el cliente final, sin IVA para revendedores) + gastos fijos. */
function margenEfectivo(precio, costo, tasaIva, params, clave) {
  const c = Number(costo);
  if (!(c > 0) || !(Number(precio) > 0)) return null;
  const base = costoBasePrecio(clave || "final", c, tasaIva) * (1 + params.gastosFijosPct / 100);
  return (Number(precio) / base - 1) * 100;
}

const fmtPct = (v) => (Math.round(v * 10) / 10).toString().replace(".", ",") + " %";

/** Precios vigentes de un producto; para los anteriores a esta versión se usan los campos viejos. */
function preciosEfectivosProducto(p) {
  const pr = p.precios || {};
  const finalViejo = p.precioMinorista != null ? Number(p.precioMinorista) : (p.precioMayorista != null ? Number(p.precioMayorista) : null);
  const final = pr.final != null ? Number(pr.final) : finalViejo;
  return {
    final,
    revMinorista: pr.revMinorista != null ? Number(pr.revMinorista) : final,
    revMayorista: pr.revMayorista != null ? Number(pr.revMayorista) : (p.precioMayorista != null ? Number(p.precioMayorista) : final),
  };
}

/** Campos de precio a guardar en un producto con un costo dado; los precios ajustados a mano se conservan. */
function aplicarPreciosAProducto(p, costo, params) {
  const auto = calcularPreciosAuto(costo, tasaIvaDe(p), params);
  if (!auto) return null;
  const manual = p.preciosManual || {};
  const actual = p.precios || {};
  const precios = {};
  const preciosManual = {};
  CLAVES_PRECIO.forEach((k) => {
    preciosManual[k] = !!manual[k] && actual[k] != null;
    precios[k] = preciosManual[k] ? Number(actual[k]) : auto[k];
  });
  return { precios, preciosManual, precioMinorista: precios.final, precioMayorista: precios.revMayorista };
}

/** Recalcula todos los productos con costo cargado (respeta los precios ajustados a mano). */
async function recalcularPreciosTodos(params) {
  const snap = await db.collection("productos").get();
  const cambios = [];
  let sinCosto = 0;
  snap.docs.forEach((d) => {
    const p = d.data();
    const campos = typeof p.costoUltimo === "number" && p.costoUltimo > 0 ? aplicarPreciosAProducto(p, p.costoUltimo, params) : null;
    if (!campos) { sinCosto += 1; return; }
    cambios.push({ ref: d.ref, campos });
  });
  for (let i = 0; i < cambios.length; i += 400) {
    const batch = db.batch();
    cambios.slice(i, i + 400).forEach((c) => batch.update(c.ref, { ...c.campos, actualizadoEn: firebase.firestore.FieldValue.serverTimestamp() }));
    await batch.commit();
  }
  return { actualizados: cambios.length, sinCosto };
}

function PreciosConfigPage() {
  const { params, cargado } = useParametrosPrecios();
  const [form, setForm] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [ejemploCosto, setEjemploCosto] = useState("100000");
  const [ejemploIva, setEjemploIva] = useState(10);

  useEffect(() => {
    if (cargado && !form) {
      setForm({
        gastosFijosPct: String(params.gastosFijosPct),
        mFinal: String(params.margenes.final), mMin: String(params.margenes.revMinorista), mMay: String(params.margenes.revMayorista),
        cMin: String(params.cantidadMinima.revMinorista), cMay: String(params.cantidadMinima.revMayorista),
      });
    }
  }, [cargado]);

  if (!form) return <div className="card"><div className="card-body">Cargando...</div></div>;
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const aParams = () => mezclarParamsPrecios({
    gastosFijosPct: form.gastosFijosPct,
    margenes: { final: form.mFinal, revMinorista: form.mMin, revMayorista: form.mMay },
    cantidadMinima: { revMinorista: form.cMin, revMayorista: form.cMay },
  });
  const valido = () => {
    const nums = [form.gastosFijosPct, form.mFinal, form.mMin, form.mMay, form.cMin, form.cMay];
    if (nums.some((v) => v === "" || isNaN(Number(v)) || Number(v) < 0)) { setError("Completá todos los valores con números iguales o mayores a 0."); return false; }
    return true;
  };
  const showToast = (m) => { setToast(m); setTimeout(() => setToast(""), 4000); };

  const guardar = async (guardarParametros) => {
    setError("");
    if (!valido()) return;
    setGuardando(true);
    try {
      const nuevos = aParams();
      if (guardarParametros) {
        await db.collection("parametros").doc("precios").set({ ...nuevos, actualizadoEn: firebase.firestore.FieldValue.serverTimestamp() });
      }
      const r = await recalcularPreciosTodos(nuevos);
      showToast(`Listo: ${r.actualizados} productos recalculados${r.sinCosto ? ` · ${r.sinCosto} sin costo cargado (conservan su precio)` : ""}.`);
    } catch (err) {
      console.error(err);
      setError("No se pudo guardar o recalcular. Revisá los permisos.");
    } finally { setGuardando(false); }
  };

  const p = aParams();
  const costoEj = Number(ejemploCosto) || 0;
  const ejemplo = calcularPreciosAuto(costoEj, ejemploIva, p);
  const baseEj = (k) => costoBasePrecio(k, costoEj, ejemploIva);
  const conGastosEj = (k) => baseEj(k) * (1 + p.gastosFijosPct / 100);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Política de precios</h1>
          <p>Los precios de venta se calculan solos: costo de compra (IVA incluido) + gastos fijos + margen según el tipo de cliente. El cliente final paga con IVA; los revendedores pagan sin IVA. Podés ajustar a mano un precio en el producto para evitar números "feos".</p>
        </div>
      </div>
      {error ? <div className="form-error">{error}</div> : null}

      <div className="card">
        <div className="card-header"><h3>Porcentajes</h3></div>
        <div className="card-body">
          <div className="field" style={{ maxWidth: 280 }}>
            <label>Gastos fijos (% sobre el costo, para todos los productos)</label>
            <input type="number" min="0" step="0.1" value={form.gastosFijosPct} onChange={(e) => set("gastosFijosPct", e.target.value)} />
          </div>
          <table className="data-table">
            <thead><tr><th>Tipo de cliente</th><th>Margen (%)</th><th>Cantidad mínima habitual</th></tr></thead>
            <tbody>
              <tr>
                <td>{TIPOS_CLIENTE.final}</td>
                <td><input type="number" min="0" step="0.1" value={form.mFinal} onChange={(e) => set("mFinal", e.target.value)} style={{ width: 110 }} /></td>
                <td style={{ color: "var(--color-text-soft)" }}>—</td>
              </tr>
              <tr>
                <td>{TIPOS_CLIENTE.revMinorista}</td>
                <td><input type="number" min="0" step="0.1" value={form.mMin} onChange={(e) => set("mMin", e.target.value)} style={{ width: 110 }} /></td>
                <td><input type="number" min="0" step="1" value={form.cMin} onChange={(e) => set("cMin", e.target.value)} style={{ width: 110 }} /></td>
              </tr>
              <tr>
                <td>{TIPOS_CLIENTE.revMayorista}</td>
                <td><input type="number" min="0" step="0.1" value={form.mMay} onChange={(e) => set("mMay", e.target.value)} style={{ width: 110 }} /></td>
                <td><input type="number" min="0" step="1" value={form.cMay} onChange={(e) => set("cMay", e.target.value)} style={{ width: 110 }} /></td>
              </tr>
            </tbody>
          </table>
          <p style={{ fontSize: 12, color: "var(--color-text-soft)", marginBottom: 0 }}>
            El tipo de cliente (en Facturación → Clientes) decide qué precio se cobra. La cantidad mínima solo genera un aviso en el punto de venta: no cambia el precio.
          </p>
        </div>
      </div>

      <div className="card">
        <div className="card-header"><h3>Ejemplo del cálculo</h3></div>
        <div className="card-body">
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            <div className="field" style={{ maxWidth: 240 }}>
              <label>Costo de ejemplo, con IVA incluido (Gs.)</label>
              <input type="number" min="0" value={ejemploCosto} onChange={(e) => setEjemploCosto(e.target.value)} />
            </div>
            <div className="field" style={{ maxWidth: 160 }}>
              <label>IVA del producto</label>
              <select value={ejemploIva} onChange={(e) => setEjemploIva(Number(e.target.value))}>
                <option value={10}>10 %</option>
                <option value={5}>5 %</option>
                <option value={0}>Exenta</option>
              </select>
            </div>
          </div>
          <table className="data-table">
            <thead><tr><th>Paso</th>{CLAVES_PRECIO.map((k) => <th key={k} style={{ textAlign: "right" }}>{TIPOS_CLIENTE[k]}</th>)}</tr></thead>
            <tbody>
              <tr><td>Costo de compra (IVA incluido)</td>{CLAVES_PRECIO.map((k) => <td key={k} style={{ textAlign: "right" }}>{nfRep(costoEj)}</td>)}</tr>
              <tr><td>Costo a usar ({ejemploIva === 0 ? "exenta" : "IVA " + ejemploIva + " %"}: solo el cliente final lo lleva)</td>{CLAVES_PRECIO.map((k) => <td key={k} style={{ textAlign: "right" }}>{nfRep(baseEj(k))}</td>)}</tr>
              <tr><td>+ Gastos fijos ({p.gastosFijosPct} %)</td>{CLAVES_PRECIO.map((k) => <td key={k} style={{ textAlign: "right" }}>{nfRep(conGastosEj(k))}</td>)}</tr>
              <tr><td>+ Margen del tipo de cliente</td>{CLAVES_PRECIO.map((k) => <td key={k} style={{ textAlign: "right" }}>{nfRep(conGastosEj(k) * (1 + p.margenes[k] / 100))} <small>({p.margenes[k]} %)</small></td>)}</tr>
              <tr style={{ fontWeight: 700 }}><td>= Precio de venta</td>{CLAVES_PRECIO.map((k) => <td key={k} style={{ textAlign: "right" }}>{ejemplo ? nfRep(ejemplo[k]) : "—"}{k === "final" ? <small style={{ fontWeight: 400 }}> con IVA</small> : <small style={{ fontWeight: 400 }}> sin IVA</small>}</td>)}</tr>
            </tbody>
          </table>
        </div>
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button type="button" className="btn btn-primary" style={{ width: "auto" }} disabled={guardando} onClick={() => guardar(true)}>
          {guardando ? "Procesando..." : "Guardar y recalcular todos los precios"}
        </button>
        <button type="button" className="btn btn-secondary" style={{ width: "auto" }} disabled={guardando} onClick={() => guardar(false)}>
          Recalcular sin guardar los porcentajes
        </button>
      </div>
      <p style={{ fontSize: 12, color: "var(--color-text-soft)" }}>
        Se recalculan los productos que tienen costo cargado. Los precios ajustados a mano se conservan. Cada nueva recepción de mercadería también actualiza el precio del producto con su nuevo costo.
      </p>
      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Stock · Productos                                                    */
/* No usa el patrón MaestroCRUD genérico porque necesita selects que    */
/* referencian otros maestros (Marca, Línea, Categoría) y un campo      */
/* numérico de precio — se arma un formulario propio, pero conserva la  */
/* misma estructura de tabla + modal + baja lógica que el resto.        */
/* ------------------------------------------------------------------ */

/** Hook chico para traer una colección de referencia (para llenar selects). */
function useColeccionSimple(collectionName) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const unsub = db.collection(collectionName).orderBy("nombre").onSnapshot((snap) => {
      setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, [collectionName]);
  return items;
}

/**
 * Genera el código interno del producto usando un contador atómico
 * (contadores/productos, sección 15.5 de la especificación) y crea el
 * documento en la misma transacción, para que el código nunca se
 * pierda o se repita aunque dos personas creen productos al mismo
 * tiempo.
 */
async function crearProductoConCodigo(datosProducto) {
  const contadorRef = db.collection("contadores").doc("productos");
  const nuevoProductoRef = db.collection("productos").doc();

  await db.runTransaction(async (tx) => {
    const contadorDoc = await tx.get(contadorRef);
    const actual = contadorDoc.exists ? (contadorDoc.data().ultimo || 0) : 0;
    const siguiente = actual + 1;
    const codigoInterno = "P-" + String(siguiente).padStart(6, "0");

    tx.set(contadorRef, { ultimo: siguiente }, { merge: true });
    tx.set(nuevoProductoRef, {
      ...datosProducto,
      codigoInterno,
      activo: true,
      creadoEn: firebase.firestore.FieldValue.serverTimestamp(),
    });
  });
}

/**
 * Exportación de Productos a Excel (SheetJS) y PDF (jsPDF + autoTable).
 * Ambas corren enteramente en el navegador — no hay servidor de por
 * medio, así que solo exportan lo que ya está cargado en pantalla.
 */

function exportarProductosExcel({ items, marcas, lineas, categorias }) {
  const nombrePorId = (lista, id) => (lista.find((x) => x.id === id) || {}).nombre || "";

  const filas = items.map((p) => ({
    "Código interno": p.codigoInterno || "",
    "Nombre / Descripción": p.nombre || "",
    "Código de barra": p.codigoBarraPrincipal || "",
    "Marca": nombrePorId(marcas, p.marcaId),
    "Línea": nombrePorId(lineas, p.lineaId),
    "Categoría": nombrePorId(categorias, p.categoriaId),
    "Costo con IVA (Gs.)": typeof p.costoUltimo === "number" ? p.costoUltimo : "",
    "Precio cliente final (Gs.)": preciosEfectivosProducto(p).final != null ? preciosEfectivosProducto(p).final : "",
    "Precio rev. minorista (Gs.)": preciosEfectivosProducto(p).revMinorista != null ? preciosEfectivosProducto(p).revMinorista : "",
    "Precio rev. mayorista (Gs.)": preciosEfectivosProducto(p).revMayorista != null ? preciosEfectivosProducto(p).revMayorista : "",
    "IVA": tasaIvaDe(p) === 0 ? "Exenta" : tasaIvaDe(p) + "%",
    "Stock": p.stockTotal != null ? Number(p.stockTotal) : 0,
    "Estado": p.activo ? "Activo" : "Inactivo",
  }));

  const hoja = XLSX.utils.json_to_sheet(filas);
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, "Productos");
  const fecha = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(libro, `productos_${fecha}.xlsx`);
}

/** Carga una imagen y devuelve sus dimensiones naturales (para no deformar el logo en el PDF). */
function obtenerDimensionesImagen(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

async function exportarProductosPDF({ items, marcas, lineas, categorias, empresaNombre, logoDataUrl }) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  let y = 14;

  if (logoDataUrl) {
    const dims = await obtenerDimensionesImagen(logoDataUrl);
    if (dims && dims.w > 0) {
      const anchoMax = 28; // mm
      const alto = anchoMax * (dims.h / dims.w);
      doc.addImage(logoDataUrl, "PNG", 14, y, anchoMax, alto);
    }
  }

  doc.setFontSize(14);
  doc.setTextColor(33, 32, 29);
  doc.text(empresaNombre || "Productos", 50, y + 6);

  doc.setFontSize(9);
  doc.setTextColor(110, 103, 96);
  doc.text(`Listado de productos — ${new Date().toLocaleDateString("es-PY")}`, 50, y + 12);

  const nombrePorId = (lista, id) => (lista.find((x) => x.id === id) || {}).nombre || "";
  const formatearGsPdf = (v) => (v != null ? Number(v).toLocaleString("es-PY") : "");

  const filas = items.map((p) => [
    p.codigoInterno || "",
    p.nombre || "",
    p.codigoBarraPrincipal || "",
    nombrePorId(marcas, p.marcaId),
    nombrePorId(lineas, p.lineaId),
    nombrePorId(categorias, p.categoriaId),
    formatearGsPdf(typeof p.costoUltimo === "number" ? p.costoUltimo : null),
    formatearGsPdf(preciosEfectivosProducto(p).final),
    formatearGsPdf(preciosEfectivosProducto(p).revMinorista),
    formatearGsPdf(preciosEfectivosProducto(p).revMayorista),
    tasaIvaDe(p) === 0 ? "Exenta" : tasaIvaDe(p) + "%",
    p.stockTotal != null ? p.stockTotal : 0,
    p.activo ? "Activo" : "Inactivo",
  ]);

  doc.autoTable({
    startY: y + 22,
    head: [["Código", "Nombre / Descripción", "Cód. barra", "Marca", "Línea", "Categoría", "Costo", "P. final", "P. rev. min.", "P. rev. may.", "IVA", "Stock", "Estado"]],
    body: filas,
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [156, 59, 87], textColor: 255 },
    alternateRowStyles: { fillColor: [247, 245, 241] },
  });

  const fecha = new Date().toISOString().slice(0, 10);
  doc.save(`productos_${fecha}.pdf`);
}

function ProductosPage({ empresaNombre, logoDataUrl }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [toast, setToast] = useState("");
  const [exportandoPdf, setExportandoPdf] = useState(false);
  const { params: paramsPrecios } = useParametrosPrecios();
  const [busqueda, setBusqueda] = useState("");
  const [filtroMarca, setFiltroMarca] = useState("");
  const [filtroCategoria, setFiltroCategoria] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("");

  const marcas = useColeccionSimple("marcas");
  const lineas = useColeccionSimple("lineas");
  const categorias = useColeccionSimple("categorias");

  useEffect(() => {
    const unsub = db.collection("productos").orderBy("codigoInterno", "desc").onSnapshot(
      (snap) => {
        setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => { console.error(err); setLoading(false); }
    );
    return () => unsub();
  }, []);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(""), 2600); };

  const handleExportarExcel = () => {
    try {
      exportarProductosExcel({ items: filtrados, marcas, lineas, categorias });
    } catch (err) {
      console.error(err);
      showToast("No se pudo generar el Excel.");
    }
  };

  const handleExportarPdf = async () => {
    setExportandoPdf(true);
    try {
      await exportarProductosPDF({ items: filtrados, marcas, lineas, categorias, empresaNombre, logoDataUrl });
    } catch (err) {
      console.error(err);
      showToast("No se pudo generar el PDF.");
    } finally {
      setExportandoPdf(false);
    }
  };

  const nombrePorId = (lista, id) => (lista.find((x) => x.id === id) || {}).nombre || "—";

  // Búsqueda sin distinguir mayúsculas ni tildes; todas las palabras deben aparecer
  // en código, nombre, códigos de barra, marca, línea o categoría.
  const normalizarBusqueda = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const terminos = normalizarBusqueda(busqueda).split(/\s+/).filter(Boolean);
  const hayFiltros = terminos.length > 0 || filtroMarca || filtroCategoria || filtroEstado;
  const filtrados = items.filter((p) => {
    if (filtroMarca && p.marcaId !== filtroMarca) return false;
    if (filtroCategoria && p.categoriaId !== filtroCategoria) return false;
    if (filtroEstado === "activo" && !p.activo) return false;
    if (filtroEstado === "inactivo" && p.activo) return false;
    if (terminos.length === 0) return true;
    const pajar = normalizarBusqueda([
      p.codigoInterno, p.nombre, p.codigoBarraPrincipal, (p.codigosBarraAdicionales || []).join(" "),
      nombrePorId(marcas, p.marcaId), nombrePorId(lineas, p.lineaId), nombrePorId(categorias, p.categoriaId),
    ].join(" "));
    return terminos.every((t) => pajar.includes(t));
  });
  const limpiarFiltros = () => { setBusqueda(""); setFiltroMarca(""); setFiltroCategoria(""); setFiltroEstado(""); };

  const formatearGs = (valor) => valor != null ? `Gs. ${Number(valor).toLocaleString("es-PY")}` : "—";

  const handleSave = async (data) => {
    try {
      const { id, ...rest } = data;
      if (id) {
        await db.collection("productos").doc(id).update({
          ...rest,
          actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
        });
        showToast("Producto actualizado.");
      } else {
        await crearProductoConCodigo(rest);
        showToast("Producto creado.");
      }
      setEditing(null);
    } catch (err) {
      console.error(err);
      showToast("No se pudo guardar. Revisá los permisos.");
    }
  };

  const toggleActivo = async (item) => {
    try {
      await db.collection("productos").doc(item.id).update({ activo: !item.activo });
    } catch (err) {
      console.error(err);
      showToast("No se pudo cambiar el estado.");
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Productos</h1>
          <p>Código interno autogenerado, código de barra, marca/línea/categoría y precios mayorista/minorista. El stock por depósito se carga con Recepción de mercadería (Compras) y se mueve entre depósitos con Traslado de mercadería.</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn btn-secondary" style={{ width: "auto" }} onClick={handleExportarPdf} disabled={exportandoPdf || filtrados.length === 0}>
            {exportandoPdf ? "Generando..." : "Exportar PDF"}
          </button>
          <button className="btn btn-secondary" style={{ width: "auto" }} onClick={handleExportarExcel} disabled={filtrados.length === 0}>
            Exportar Excel
          </button>
          <button className="btn btn-primary" style={{ width: "auto" }} onClick={() => setEditing({})}>
            + Nuevo
          </button>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="card-body" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}>
          <div className="field" style={{ marginBottom: 0, flex: "2 1 280px" }}>
            <label>Buscar producto</label>
            <input
              type="search"
              autoFocus
              placeholder="Nombre, código interno, código de barra, marca, línea o categoría..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
          <div className="field" style={{ marginBottom: 0, flex: "1 1 160px" }}>
            <label>Marca</label>
            <select value={filtroMarca} onChange={(e) => setFiltroMarca(e.target.value)}>
              <option value="">Todas</option>
              {marcas.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0, flex: "1 1 160px" }}>
            <label>Categoría</label>
            <select value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)}>
              <option value="">Todas</option>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0, flex: "1 1 120px" }}>
            <label>Estado</label>
            <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
              <option value="">Todos</option>
              <option value="activo">Activos</option>
              <option value="inactivo">Inactivos</option>
            </select>
          </div>
          {hayFiltros ? (
            <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={limpiarFiltros}>Limpiar</button>
          ) : null}
        </div>
        <div className="card-body" style={{ paddingTop: 0, fontSize: 12.5, color: "var(--color-text-soft)" }}>
          {loading ? "" : hayFiltros ? `Mostrando ${filtrados.length} de ${items.length} productos. Los botones de exportar usan este resultado.` : `${items.length} productos`}
        </div>
      </div>

      <div className="card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th></th>
                <th>Código interno</th>
                <th>Nombre / Descripción</th>
                <th>Código de barra</th>
                <th>Marca</th>
                <th>Línea</th>
                <th>Categoría</th>
                <th>Costo</th>
                <th>Cliente final</th>
                <th>Rev. minorista</th>
                <th>Rev. mayorista</th>
                <th>IVA</th>
                <th>Stock</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={15}>Cargando...</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={15} style={{ color: "var(--color-text-soft)" }}>
                  Todavía no hay productos. Usá "+ Nuevo" para crear el primero
                  {marcas.length === 0 ? " (necesitás al menos una marca cargada)." : "."}
                </td></tr>
              ) : filtrados.length === 0 ? (
                <tr><td colSpan={15} style={{ color: "var(--color-text-soft)" }}>
                  Ningún producto coincide con la búsqueda.
                </td></tr>
              ) : filtrados.map((p) => (
                <tr key={p.id}>
                  <td>
                    {p.imagenDataUrl ? (
                      <img src={p.imagenDataUrl} alt={p.nombre} className="producto-thumb" />
                    ) : (
                      <div className="producto-thumb producto-thumb-empty" />
                    )}
                  </td>
                  <td>{p.codigoInterno || "—"}</td>
                  <td>{p.nombre}</td>
                  <td>
                    {p.codigoBarraPrincipal || "—"}
                    {p.codigosBarraAdicionales && p.codigosBarraAdicionales.length > 0 ? (
                      <span style={{ color: "var(--color-text-soft)", fontSize: 11.5 }}>
                        {" "}(+{p.codigosBarraAdicionales.length})
                      </span>
                    ) : null}
                  </td>
                  <td>{nombrePorId(marcas, p.marcaId)}</td>
                  <td>{nombrePorId(lineas, p.lineaId)}</td>
                  <td>{nombrePorId(categorias, p.categoriaId)}</td>
                  <td>{typeof p.costoUltimo === "number" ? formatearGs(p.costoUltimo) : "—"}</td>
                  {CLAVES_PRECIO.map((k) => (
                    <td key={k} title={p.preciosManual && p.preciosManual[k] ? "Precio ajustado a mano" : ""}>
                      {formatearGs(preciosEfectivosProducto(p)[k])}{p.preciosManual && p.preciosManual[k] ? " ✎" : ""}
                    </td>
                  ))}
                  <td>{tasaIvaDe(p) === 0 ? "Exenta" : tasaIvaDe(p) + "%"}</td>
                  <td>{p.stockTotal != null ? p.stockTotal : 0}</td>
                  <td>
                    <span className={"status-pill " + (p.activo ? "active" : "inactive")}>
                      {p.activo ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button className="icon-btn" onClick={() => setEditing(p)}>Editar</button>
                      <button className="icon-btn" onClick={() => toggleActivo(p)}>
                        {p.activo ? "Desactivar" : "Activar"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing !== null ? (
        <ProductoFormModal
          params={paramsPrecios}
          initial={editing}
          marcas={marcas}
          lineas={lineas}
          categorias={categorias}
          onClose={() => setEditing(null)}
          onSave={handleSave}
        />
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

function ProductoFormModal({ initial, params, marcas, lineas, categorias, onClose, onSave }) {
  const [nombre, setNombre] = useState(initial.nombre || "");
  const [imagenDataUrl, setImagenDataUrl] = useState(initial.imagenDataUrl || "");
  const [imagenNueva, setImagenNueva] = useState("");
  const [quitarImagen, setQuitarImagen] = useState(false);
  const [imagenError, setImagenError] = useState("");
  const [codigoBarraPrincipal, setCodigoBarraPrincipal] = useState(initial.codigoBarraPrincipal || "");
  const [codigosAdicionales, setCodigosAdicionales] = useState(initial.codigosBarraAdicionales || []);
  const [marcaId, setMarcaId] = useState(initial.marcaId || "");
  const [lineaId, setLineaId] = useState(initial.lineaId || "");
  const [categoriaId, setCategoriaId] = useState(initial.categoriaId || "");
  const [tasaIva, setTasaIva] = useState(String(initial.tasaIva != null ? initial.tasaIva : 10));
  const [costo, setCosto] = useState(typeof initial.costoUltimo === "number" ? String(initial.costoUltimo) : "");
  const efectivosIni = preciosEfectivosProducto(initial);
  const [manual, setManual] = useState(() => {
    const m = {};
    CLAVES_PRECIO.forEach((k) => { m[k] = !!(initial.preciosManual && initial.preciosManual[k] && initial.precios && initial.precios[k] != null); });
    return m;
  });
  const [valores, setValores] = useState(() => {
    const v = {};
    CLAVES_PRECIO.forEach((k) => { v[k] = efectivosIni[k] != null ? String(efectivosIni[k]) : ""; });
    return v;
  });
  const auto = calcularPreciosAuto(costo, Number(tasaIva), params);
  const precioMostrado = (k) => (auto && !manual[k] ? String(auto[k]) : valores[k]);
  const cambiarPrecio = (k, v) => {
    setValores((o) => ({ ...o, [k]: v }));
    setManual((o) => ({ ...o, [k]: auto ? v !== "" && Number(v) !== auto[k] : v !== "" }));
  };
  const volverAuto = (k) => { setManual((o) => ({ ...o, [k]: false })); setValores((o) => ({ ...o, [k]: String(auto[k]) })); };
  const [saving, setSaving] = useState(false);

  const agregarCodigoAdicional = () => setCodigosAdicionales((arr) => [...arr, ""]);
  const cambiarCodigoAdicional = (i, valor) =>
    setCodigosAdicionales((arr) => arr.map((c, idx) => (idx === i ? valor : c)));
  const quitarCodigoAdicional = (i) =>
    setCodigosAdicionales((arr) => arr.filter((_, idx) => idx !== i));

  const handleImagenChange = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setImagenError("");
    try {
      const dataUrl = await redimensionarImagenADataUrl(file, 480, "image/jpeg", 0.8);
      setImagenNueva(dataUrl);
      setQuitarImagen(false);
    } catch (err) {
      setImagenError(err.message);
    }
  };

  const handleQuitarImagen = () => {
    setImagenNueva("");
    // Solo marcar "quitar" (que manda FieldValue.delete()) si había una
    // imagen ya guardada; si era una recién elegida y todavía no se
    // guardó, alcanza con limpiar la selección.
    if (initial.imagenDataUrl) setQuitarImagen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      id: initial.id,
      nombre,
      codigoBarraPrincipal: codigoBarraPrincipal || null,
      codigosBarraAdicionales: codigosAdicionales.map((c) => c.trim()).filter(Boolean),
      marcaId: marcaId || null,
      lineaId: lineaId || null,
      categoriaId: categoriaId || null,
      tasaIva: Number(tasaIva),
    };
    if (costo !== "" && Number(costo) >= 0) payload.costoUltimo = Number(costo);
    const precios = {};
    CLAVES_PRECIO.forEach((k) => {
      const v = precioMostrado(k);
      precios[k] = v === "" ? null : Number(v);
    });
    payload.precios = precios;
    payload.preciosManual = {};
    CLAVES_PRECIO.forEach((k) => { payload.preciosManual[k] = !!manual[k] && precios[k] != null; });
    payload.precioMinorista = precios.final;
    payload.precioMayorista = precios.revMayorista;
    if (imagenNueva) {
      payload.imagenDataUrl = imagenNueva;
    } else if (quitarImagen) {
      payload.imagenDataUrl = firebase.firestore.FieldValue.delete();
    }
    await onSave(payload);
    setSaving(false);
  };

  const imagenAMostrar = imagenNueva || (!quitarImagen ? imagenDataUrl : "");

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal">
        <form onSubmit={handleSubmit}>
          <div className="modal-header">
            <h3>{initial.id ? "Editar producto" : "Nuevo producto"}</h3>
            <button type="button" className="modal-close" onClick={onClose}>×</button>
          </div>
          <div className="modal-body">
            <div className="field">
              <label>Imagen del producto (opcional)</label>
              {imagenAMostrar ? (
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
                  <img
                    src={imagenAMostrar}
                    alt={nombre || "Producto"}
                    style={{ width: 72, height: 72, objectFit: "cover", border: "1px solid var(--color-border)", borderRadius: "var(--radius)" }}
                  />
                  <button type="button" className="icon-btn" onClick={handleQuitarImagen}>Quitar imagen</button>
                </div>
              ) : (
                <p style={{ fontSize: 12, color: "var(--color-text-soft)", marginTop: 0 }}>
                  Todavía no hay una foto cargada para este producto.
                </p>
              )}
              <input type="file" accept="image/png,image/jpeg" onChange={handleImagenChange} />
              {imagenError ? <div className="form-error" style={{ marginTop: 8 }}>{imagenError}</div> : null}
            </div>

            {initial.id ? (
              <div className="field">
                <label>Código interno</label>
                <input value={initial.codigoInterno || ""} disabled style={{ background: "var(--color-bg)", color: "var(--color-text-soft)" }} />
              </div>
            ) : (
              <p style={{ fontSize: 12, color: "var(--color-text-soft)", marginTop: 0 }}>
                El código interno se genera automáticamente al guardar.
              </p>
            )}

            <div className="field">
              <label>Nombre / Descripción</label>
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} required />
            </div>

            <div className="field">
              <label>Código de barra</label>
              <input value={codigoBarraPrincipal} onChange={(e) => setCodigoBarraPrincipal(e.target.value)} placeholder="El que viene en la caja" />
            </div>

            <div className="field">
              <label>Códigos de barra adicionales (opcional)</label>
              {codigosAdicionales.map((c, i) => (
                <div key={i} style={{ display: "flex", gap: 6, marginBottom: 6 }}>
                  <input
                    value={c}
                    onChange={(e) => cambiarCodigoAdicional(i, e.target.value)}
                    placeholder={`Código adicional ${i + 1}`}
                  />
                  <button type="button" className="icon-btn" onClick={() => quitarCodigoAdicional(i)}>Quitar</button>
                </div>
              ))}
              <button type="button" className="btn btn-secondary" style={{ width: "auto", marginTop: 4 }} onClick={agregarCodigoAdicional}>
                + Agregar código de barra
              </button>
            </div>

            <div className="field">
              <label>Marca</label>
              <select value={marcaId} onChange={(e) => setMarcaId(e.target.value)}>
                <option value="">— Sin marca —</option>
                {marcas.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Línea</label>
              <select value={lineaId} onChange={(e) => setLineaId(e.target.value)}>
                <option value="">— Sin línea —</option>
                {lineas.map((l) => <option key={l.id} value={l.id}>{l.nombre}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Categoría</label>
              <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
                <option value="">— Sin categoría —</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </div>

            <div className="field">
              <label>Costo del producto, con IVA incluido (Gs.)</label>
              <input type="number" min="0" step="1" value={costo} onChange={(e) => setCosto(e.target.value)}
                placeholder="Se actualiza solo con cada recepción de mercadería" />
              <p style={{ fontSize: 11.5, color: "var(--color-text-faint)", margin: "4px 0 0" }}>
                Los precios se calculan solos: costo + gastos fijos ({params.gastosFijosPct} %) + margen del tipo de cliente. El cliente final paga con IVA; los revendedores, sin IVA (se descuenta el IVA del costo).
              </p>
            </div>
            {CLAVES_PRECIO.map((k) => {
              const valor = precioMostrado(k);
              const efec = auto && valor !== "" ? margenEfectivo(Number(valor), Number(costo), Number(tasaIva), params, k) : null;
              return (
                <div className="field" key={k}>
                  <label>Precio {TIPOS_CLIENTE[k].toLowerCase()} (Gs., {k === "final" ? "con IVA" : "sin IVA"})</label>
                  <input type="number" min="0" step="1" value={valor} onChange={(e) => cambiarPrecio(k, e.target.value)} />
                  {auto && manual[k] ? (
                    <div style={{ fontSize: 12, margin: "6px 0 0", padding: "6px 10px", background: "#fff4d6", border: "1px solid #e8d08a", borderRadius: "var(--radius)" }}>
                      Precio ajustado a mano: el margen de {TIPOS_CLIENTE[k]} pasa de {params.margenes[k]} % a {efec != null ? fmtPct(efec) : "—"}.
                      Los gastos fijos ({params.gastosFijosPct} %) no se modifican.{" "}
                      <button type="button" className="icon-btn" onClick={() => volverAuto(k)}>Volver al automático ({formatoGs(auto[k])})</button>
                    </div>
                  ) : auto ? (
                    <p style={{ fontSize: 11.5, color: "var(--color-text-faint)", margin: "4px 0 0" }}>Automático · margen {params.margenes[k]} %</p>
                  ) : (
                    <p style={{ fontSize: 11.5, color: "var(--color-text-faint)", margin: "4px 0 0" }}>Cargá el costo para calcularlo automáticamente.</p>
                  )}
                </div>
              );
            })}
            <div className="field">
              <label>IVA</label>
              <select value={tasaIva} onChange={(e) => setTasaIva(e.target.value)}>
                <option value="10">10 %</option>
                <option value="5">5 %</option>
                <option value="0">Exenta</option>
              </select>
              <p style={{ fontSize: 11.5, color: "var(--color-text-faint)", margin: "4px 0 0" }}>
                Los precios de venta incluyen el IVA. Si cambiás la tasa, se recalculan los precios automáticos.
              </p>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" style={{ width: "auto" }} disabled={saving}>
              {saving ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Stock · Traslado de mercadería                                       */
/* Mueve stock entre depósitos usando una "nota de remisión": un         */
/* documento con cabecera (origen, destino, fecha) y una lista de ítems  */
/* (producto + cantidad). Al confirmarla, se genera UN movimiento de     */
/* stock inmutable por cada ítem (ver más abajo) y se actualiza          */
/* producto.stockPorDeposito — todo en una sola transacción atómica.     */
/*                                                                        */
/* La remisión en sí también es inmutable (colección `remisiones`): no   */
/* se edita ni se borra una vez creada. Si hay un error, se hace otra    */
/* remisión en sentido inverso.                                          */
/* ------------------------------------------------------------------ */

async function crearTrasladoMercaderia({
  depositoOrigenId, depositoDestinoId, items, observaciones, usuarioId, usuarioNombre,
}) {
  const contadorRemisionRef = db.collection("contadores").doc("remisiones");
  const contadorMovRef = db.collection("contadores").doc("movimientosStock");
  const remisionRef = db.collection("remisiones").doc();
  const productoRefs = items.map((it) => db.collection("productos").doc(it.productoId));

  await db.runTransaction(async (tx) => {
    // Todas las lecturas van primero (regla de las transacciones de Firestore).
    const productoDocs = await Promise.all(productoRefs.map((ref) => tx.get(ref)));
    const contadorRemisionDoc = await tx.get(contadorRemisionRef);
    const contadorMovDoc = await tx.get(contadorMovRef);

    let siguienteRemision = (contadorRemisionDoc.exists ? contadorRemisionDoc.data().ultimo || 0 : 0) + 1;
    let siguienteMov = contadorMovDoc.exists ? contadorMovDoc.data().ultimo || 0 : 0;
    const codigoRemision = "R-" + String(siguienteRemision).padStart(6, "0");

    const itemsGuardados = [];

    items.forEach((it, idx) => {
      const doc = productoDocs[idx];
      if (!doc.exists) throw new Error("Uno de los productos ya no existe.");
      const nombreProducto = doc.data().nombre;
      const stockPorDeposito = { ...(doc.data().stockPorDeposito || {}) };
      const actualOrigen = stockPorDeposito[depositoOrigenId] || 0;
      if (actualOrigen < it.cantidad) {
        throw new Error(`Stock insuficiente de "${nombreProducto}" en el depósito de origen (hay ${actualOrigen}, se pidió ${it.cantidad}).`);
      }
      stockPorDeposito[depositoOrigenId] = actualOrigen - it.cantidad;
      stockPorDeposito[depositoDestinoId] = (stockPorDeposito[depositoDestinoId] || 0) + it.cantidad;
      const stockTotal = Object.values(stockPorDeposito).reduce((a, b) => a + b, 0);

      tx.update(productoRefs[idx], {
        stockPorDeposito,
        stockTotal,
        actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
      });

      siguienteMov += 1;
      const codigoMovimiento = "M-" + String(siguienteMov).padStart(6, "0");
      const movRef = db.collection("movimientosStock").doc();
      tx.set(movRef, {
        codigoMovimiento,
        tipo: "transferencia",
        productoId: it.productoId,
        depositoOrigenId,
        depositoDestinoId,
        cantidad: it.cantidad,
        motivo: `Traslado ${codigoRemision}`,
        remisionId: remisionRef.id,
        codigoRemision,
        usuarioId,
        usuarioNombre,
        fecha: firebase.firestore.FieldValue.serverTimestamp(),
      });

      itemsGuardados.push({ productoId: it.productoId, nombreProducto, cantidad: it.cantidad });
    });

    tx.set(contadorRemisionRef, { ultimo: siguienteRemision }, { merge: true });
    tx.set(contadorMovRef, { ultimo: siguienteMov }, { merge: true });
    tx.set(remisionRef, {
      codigoRemision,
      depositoOrigenId,
      depositoDestinoId,
      observaciones: observaciones || null,
      items: itemsGuardados,
      totalItems: itemsGuardados.length,
      usuarioId,
      usuarioNombre,
      fecha: firebase.firestore.FieldValue.serverTimestamp(),
    });
  });
}

/** Buscador simple de producto: filtra por nombre, código interno o código de barra. */
function ProductoPicker({ productos, value, onChange, placeholder }) {
  const [query, setQuery] = useState("");
  const [abierto, setAbierto] = useState(false);

  const seleccionado = productos.find((p) => p.id === value);

  const resultados = useMemo(() => {
    if (!query.trim()) return productos.slice(0, 20);
    const q = query.trim().toLowerCase();
    return productos
      .filter((p) =>
        (p.nombre || "").toLowerCase().includes(q) ||
        (p.codigoInterno || "").toLowerCase().includes(q) ||
        (p.codigoBarraPrincipal || "").toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [productos, query]);

  if (seleccionado && !abierto) {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 10, border: "1px solid var(--color-border-strong)", borderRadius: "var(--radius)", padding: "8px 11px" }}>
        {seleccionado.imagenDataUrl ? (
          <img src={seleccionado.imagenDataUrl} alt="" style={{ width: 28, height: 28, objectFit: "cover", borderRadius: 4 }} />
        ) : null}
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 600, fontSize: 13 }}>{seleccionado.nombre}</div>
          <div style={{ fontSize: 11, color: "var(--color-text-soft)" }}>{seleccionado.codigoInterno}</div>
        </div>
        <button type="button" className="icon-btn" onClick={() => { setAbierto(true); setQuery(""); }}>Cambiar</button>
      </div>
    );
  }

  return (
    <div>
      <input
        placeholder={placeholder || "Buscar por nombre, código interno o código de barra..."}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => setAbierto(true)}
        autoFocus={abierto}
      />
      {abierto ? (
        <div style={{ border: "1px solid var(--color-border)", borderRadius: "var(--radius)", marginTop: 6, maxHeight: 200, overflowY: "auto" }}>
          {resultados.length === 0 ? (
            <div style={{ padding: 10, fontSize: 12.5, color: "var(--color-text-soft)" }}>Sin resultados.</div>
          ) : resultados.map((p) => (
            <button
              type="button"
              key={p.id}
              onClick={() => { onChange(p.id); setAbierto(false); }}
              style={{ display: "flex", width: "100%", alignItems: "center", gap: 10, padding: "8px 11px", background: "none", border: "none", borderBottom: "1px solid var(--color-border)", textAlign: "left", cursor: "pointer", fontSize: 13 }}
            >
              <span style={{ flex: 1 }}>{p.nombre}</span>
              <span style={{ fontSize: 11.5, color: "var(--color-text-soft)" }}>{p.codigoInterno}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function TrasladoMercaderiaPage({ currentUid, currentUserName }) {
  const [remisiones, setRemisiones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creando, setCreando] = useState(false);
  const [verDetalle, setVerDetalle] = useState(null);
  const [toast, setToast] = useState("");

  const depositos = useColeccionSimple("depositos");

  useEffect(() => {
    const unsub = db.collection("remisiones").orderBy("fecha", "desc").limit(100).onSnapshot(
      (snap) => {
        setRemisiones(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => { console.error(err); setLoading(false); }
    );
    return () => unsub();
  }, []);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(""), 3000); };
  const nombreDeposito = (id) => (depositos.find((d) => d.id === id) || {}).nombre || "—";

  const handleCrear = async (datos) => {
    await crearTrasladoMercaderia({ ...datos, usuarioId: currentUid, usuarioNombre: currentUserName });
    showToast(`Remisión creada. El stock ya se actualizó.`);
    setCreando(false);
  };

  if (creando) {
    return (
      <RemisionForm
        depositos={depositos}
        onCancel={() => setCreando(false)}
        onCrear={handleCrear}
      />
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Traslado de mercadería</h1>
          <p>Mueve stock de un depósito a otro con una nota de remisión. Genera automáticamente el historial en Movimientos de stock.</p>
        </div>
        <button className="btn btn-primary" style={{ width: "auto" }} onClick={() => setCreando(true)}>
          + Nueva remisión
        </button>
      </div>

      <div className="card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Remisión</th>
                <th>Fecha</th>
                <th>Origen</th>
                <th>Destino</th>
                <th>Ítems</th>
                <th>Usuario</th>
                <th>Observaciones</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8}>Cargando...</td></tr>
              ) : remisiones.length === 0 ? (
                <tr><td colSpan={8} style={{ color: "var(--color-text-soft)" }}>
                  Todavía no hay remisiones. Usá "+ Nueva remisión" para trasladar mercadería entre depósitos
                  {depositos.length < 2 ? " (necesitás al menos dos depósitos cargados)." : "."}
                </td></tr>
              ) : remisiones.map((r) => (
                <tr key={r.id}>
                  <td>{r.codigoRemision}</td>
                  <td>{r.fecha && r.fecha.toDate ? r.fecha.toDate().toLocaleString("es-PY") : "—"}</td>
                  <td>{nombreDeposito(r.depositoOrigenId)}</td>
                  <td>{nombreDeposito(r.depositoDestinoId)}</td>
                  <td>{r.totalItems}</td>
                  <td>{r.usuarioNombre || "—"}</td>
                  <td>{r.observaciones || "—"}</td>
                  <td>
                    <button className="icon-btn" onClick={() => setVerDetalle(r)}>Ver ítems</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {verDetalle ? (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setVerDetalle(null); }}>
          <div className="modal">
            <div className="modal-header">
              <h3>Detalle de {verDetalle.codigoRemision}</h3>
              <button type="button" className="modal-close" onClick={() => setVerDetalle(null)}>×</button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 12.5, color: "var(--color-text-soft)", marginTop: 0 }}>
                {nombreDeposito(verDetalle.depositoOrigenId)} → {nombreDeposito(verDetalle.depositoDestinoId)}
              </p>
              <table className="data-table">
                <thead><tr><th>Producto</th><th>Cantidad</th></tr></thead>
                <tbody>
                  {(verDetalle.items || []).map((it, i) => (
                    <tr key={i}><td>{it.nombreProducto}</td><td>{it.cantidad}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setVerDetalle(null)}>Cerrar</button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

function RemisionForm({ depositos, onCancel, onCrear }) {
  const [depositoOrigenId, setDepositoOrigenId] = useState("");
  const [depositoDestinoId, setDepositoDestinoId] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [items, setItems] = useState([{ productoId: "", cantidad: "" }]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const productos = useColeccionSimple("productos");

  const stockEnOrigen = (productoId) => {
    if (!productoId || !depositoOrigenId) return null;
    const p = productos.find((x) => x.id === productoId);
    if (!p) return null;
    return (p.stockPorDeposito || {})[depositoOrigenId] || 0;
  };

  const cambiarItem = (i, campo, valor) =>
    setItems((arr) => arr.map((it, idx) => (idx === i ? { ...it, [campo]: valor } : it)));
  const agregarItem = () => setItems((arr) => [...arr, { productoId: "", cantidad: "" }]);
  const quitarItem = (i) => setItems((arr) => arr.filter((_, idx) => idx !== i));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!depositoOrigenId || !depositoDestinoId) {
      setError("Elegí depósito de origen y de destino.");
      return;
    }
    if (depositoOrigenId === depositoDestinoId) {
      setError("Origen y destino no pueden ser el mismo depósito.");
      return;
    }
    const itemsValidos = items.filter((it) => it.productoId && it.cantidad !== "" && Number(it.cantidad) > 0);
    if (itemsValidos.length === 0) {
      setError("Agregá al menos un producto con cantidad mayor a 0.");
      return;
    }

    const idsRem = itemsValidos.map((it) => it.productoId);
    if (new Set(idsRem).size !== idsRem.length) {
      setError("Hay un producto repetido. Sumá las cantidades en una sola línea.");
      return;
    }

    setSaving(true);
    try {
      await onCrear({
        depositoOrigenId,
        depositoDestinoId,
        observaciones,
        items: itemsValidos.map((it) => ({ productoId: it.productoId, cantidad: Number(it.cantidad) })),
      });
    } catch (err) {
      console.error(err);
      setError(err.message || "No se pudo crear la remisión.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Nueva remisión</h1>
          <p>Elegí origen, destino, y los productos con la cantidad a trasladar.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        {error ? <div className="form-error">{error}</div> : null}

        <div className="card">
          <div className="card-body">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div className="field">
                <label>Depósito de origen</label>
                <select value={depositoOrigenId} onChange={(e) => setDepositoOrigenId(e.target.value)}>
                  <option value="">— Elegir —</option>
                  {depositos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Depósito de destino</label>
                <select value={depositoDestinoId} onChange={(e) => setDepositoDestinoId(e.target.value)}>
                  <option value="">— Elegir —</option>
                  {depositos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                </select>
              </div>
            </div>
            <div className="field" style={{ marginTop: 4 }}>
              <label>Observaciones (opcional)</label>
              <input value={observaciones} onChange={(e) => setObservaciones(e.target.value)} placeholder="Ej: transportista, número de guía externa..." />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h3>Productos a trasladar</h3></div>
          <div className="card-body">
            {items.map((it, i) => (
              <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 12 }}>
                <div style={{ flex: 1 }}>
                  <ProductoPicker
                    productos={productos}
                    value={it.productoId}
                    onChange={(id) => cambiarItem(i, "productoId", id)}
                  />
                  {it.productoId && depositoOrigenId ? (
                    <p style={{ fontSize: 11.5, color: "var(--color-text-soft)", margin: "4px 0 0" }}>
                      Stock actual en origen: {stockEnOrigen(it.productoId)}
                    </p>
                  ) : null}
                </div>
                <input
                  type="number" min="1" step="1" placeholder="Cantidad"
                  style={{ width: 110 }}
                  value={it.cantidad}
                  onChange={(e) => cambiarItem(i, "cantidad", e.target.value)}
                />
                <button type="button" className="icon-btn" onClick={() => quitarItem(i)} disabled={items.length === 1}>
                  Quitar
                </button>
              </div>
            ))}
            <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={agregarItem}>
              + Agregar producto
            </button>
          </div>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={onCancel}>Cancelar</button>
          <button type="submit" className="btn btn-primary" style={{ width: "auto" }} disabled={saving}>
            {saving ? "Guardando..." : "Confirmar remisión"}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Compras · Recepción de mercadería                                    */
/* Ingreso de stock contra la factura del proveedor. El campo           */
/* ordenCompraId queda reservado (null) para vincular más adelante      */
/* una Orden de compra sin cambiar el modelo de datos.                  */
/* ------------------------------------------------------------------ */

/** Costo unitario con IVA de una línea de recepción. Si el costo se cargó sin IVA, se le suma el IVA del producto (10, 5 o exenta). */
function costoConIvaRecepcion(costo, tasaIva, sinIva) {
  const c = Number(costo) || 0;
  return sinIva ? Math.round(c * (1 + (Number(tasaIva) || 0) / 100)) : c;
}

async function crearRecepcionMercaderia({
  proveedorId, depositoId, numeroDocumento, observaciones, items, ordenCompraId, condicion, fechaVencimiento, usuarioId, usuarioNombre, costosSinIva,
}) {
  const contadorRecRef = db.collection("contadores").doc("recepciones");
  const contadorMovRef = db.collection("contadores").doc("movimientosStock");
  const recepcionRef = db.collection("recepciones").doc();
  const proveedorRef = db.collection("proveedores").doc(proveedorId);
  const ordenRef = ordenCompraId ? db.collection("ordenesCompra").doc(ordenCompraId) : null;
  const productoRefs = items.map((it) => db.collection("productos").doc(it.productoId));

  await db.runTransaction(async (tx) => {
    // Todas las lecturas primero.
    const ordenDoc = ordenRef ? await tx.get(ordenRef) : null;
    const proveedorDoc = await tx.get(proveedorRef);
    const productoDocs = await Promise.all(productoRefs.map((ref) => tx.get(ref)));
    const contadorRecDoc = await tx.get(contadorRecRef);
    const contadorMovDoc = await tx.get(contadorMovRef);
    const paramsDoc = await tx.get(db.collection("parametros").doc("precios"));
    const paramsPrecios = mezclarParamsPrecios(paramsDoc.exists ? paramsDoc.data() : null);

    if (!proveedorDoc.exists) throw new Error("El proveedor ya no existe.");

    let ordenItems = null;
    if (ordenDoc) {
      if (!ordenDoc.exists) throw new Error("La orden de compra ya no existe.");
      const od = ordenDoc.data();
      if (od.estado !== "pendiente" && od.estado !== "parcial") {
        throw new Error(`La orden ${od.codigoOrden} está ${ESTADOS_OC[od.estado] || od.estado} y no admite recepciones.`);
      }
      if (od.proveedorId !== proveedorId) throw new Error("La orden pertenece a otro proveedor.");
      ordenItems = (od.items || []).map((x) => ({ ...x }));
      items.forEach((it) => {
        const oi = ordenItems.find((x) => x.productoId === it.productoId);
        if (!oi) throw new Error("Hay un producto que no está en la orden de compra.");
        const pendiente = oi.cantidad - (oi.cantidadRecibida || 0);
        if (it.cantidad > pendiente) {
          throw new Error(`"${oi.nombreProducto}": se intenta recibir ${it.cantidad} pero solo quedan ${pendiente} pendientes en la orden.`);
        }
        oi.cantidadRecibida = (oi.cantidadRecibida || 0) + it.cantidad;
      });
    }

    const siguienteRec = (contadorRecDoc.exists ? contadorRecDoc.data().ultimo || 0 : 0) + 1;
    let siguienteMov = contadorMovDoc.exists ? contadorMovDoc.data().ultimo || 0 : 0;
    const codigoRecepcion = "RC-" + String(siguienteRec).padStart(6, "0");

    const itemsGuardados = [];
    let total = 0;
    let totalSinIva = 0;

    items.forEach((it, idx) => {
      const doc = productoDocs[idx];
      if (!doc.exists) throw new Error("Uno de los productos ya no existe.");
      const nombreProducto = doc.data().nombre;
      // v0.31.0: el sistema guarda siempre el costo CON IVA; si se cargó sin IVA, se convierte con la tasa del producto.
      const tasaIva = tasaIvaDe(doc.data());
      const costoIngresado = it.costoUnitario;
      it = { ...it, costoUnitario: costoConIvaRecepcion(costoIngresado, tasaIva, costosSinIva) };
      const stockPorDeposito = { ...(doc.data().stockPorDeposito || {}) };
      stockPorDeposito[depositoId] = (stockPorDeposito[depositoId] || 0) + it.cantidad;
      const stockTotal = Object.values(stockPorDeposito).reduce((a, b) => a + b, 0);

      tx.update(productoRefs[idx], {
        stockPorDeposito,
        stockTotal,
        costoUltimo: it.costoUnitario,
        ...(aplicarPreciosAProducto(doc.data(), it.costoUnitario, paramsPrecios) || {}),
        actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
      });

      siguienteMov += 1;
      const codigoMovimiento = "M-" + String(siguienteMov).padStart(6, "0");
      tx.set(db.collection("movimientosStock").doc(), {
        codigoMovimiento,
        tipo: "ingreso",
        productoId: it.productoId,
        depositoOrigenId: null,
        depositoDestinoId: depositoId,
        cantidad: it.cantidad,
        motivo: `Recepción ${codigoRecepcion}`,
        recepcionId: recepcionRef.id,
        codigoRecepcion,
        usuarioId,
        usuarioNombre,
        fecha: firebase.firestore.FieldValue.serverTimestamp(),
      });

      const subtotal = it.cantidad * it.costoUnitario;
      total += subtotal;
      totalSinIva += costosSinIva ? Math.round(it.cantidad * costoIngresado) : Math.round(subtotal / (1 + tasaIva / 100));
      itemsGuardados.push({
        productoId: it.productoId, nombreProducto,
        cantidad: it.cantidad, costoUnitario: it.costoUnitario, subtotal,
        costoIngresado, tasaIva,
      });
    });

    if (ordenRef && ordenItems) {
      const completa = ordenItems.every((x) => (x.cantidadRecibida || 0) >= x.cantidad);
      tx.update(ordenRef, {
        items: ordenItems,
        estado: completa ? "recibida" : "parcial",
        actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
      });
    }

    tx.set(contadorRecRef, { ultimo: siguienteRec }, { merge: true });
    tx.set(contadorMovRef, { ultimo: siguienteMov }, { merge: true });
    tx.set(recepcionRef, {
      codigoRecepcion,
      proveedorId,
      proveedorNombre: proveedorDoc.data().nombre,
      depositoId,
      numeroDocumento: numeroDocumento || null,
      condicion: condicion === "credito" ? "credito" : "contado",
      saldoPendiente: condicion === "credito" ? total : 0,
      fechaVencimiento: condicion === "credito" && fechaVencimiento ? fechaVencimiento : null,
      ordenCompraId: ordenCompraId || null,
      codigoOrdenCompra: ordenDoc ? ordenDoc.data().codigoOrden : null,
      observaciones: observaciones || null,
      items: itemsGuardados,
      totalItems: itemsGuardados.length,
      costosSinIva: !!costosSinIva,
      totalSinIva,
      totalIva: total - totalSinIva,
      total,
      usuarioId,
      usuarioNombre,
      fecha: firebase.firestore.FieldValue.serverTimestamp(),
    });
  });
}

/**
 * Anula una recepción de mercadería: saca del depósito lo que había entrado,
 * restituye el costo anterior (si esta era la última compra del producto) y
 * devuelve a la orden de compra lo recibido. No se puede anular si la factura
 * a crédito ya tiene pagos o si la mercadería ya no está en el depósito.
 */
async function anularRecepcion({ recepcionId, motivo, usuarioId, usuarioNombre }) {
  const recRef = db.collection("recepciones").doc(recepcionId);
  const contadorMovRef = db.collection("contadores").doc("movimientosStock");

  // Costo anterior de cada producto (consulta previa: una transacción no admite consultas).
  const recSnap = await recRef.get();
  if (!recSnap.exists) throw new Error("La recepción ya no existe.");
  const recPrevia = { id: recSnap.id, ...recSnap.data() };
  const msDe = (t) => (t && t.toMillis ? t.toMillis() : t && t.toDate ? t.toDate().getTime() : 0);
  const otrasSnap = await db.collection("recepciones").orderBy("fecha", "desc").limit(500).get();
  const otras = otrasSnap.docs.filter((d) => d.id !== recepcionId && d.data().estado !== "anulada").map((d) => d.data());
  const costoTras = {};
  (recPrevia.items || []).forEach((it) => {
    const contiene = (o) => (o.items || []).find((x) => x.productoId === it.productoId);
    const hayPosterior = otras.some((o) => msDe(o.fecha) > msDe(recPrevia.fecha) && contiene(o));
    const previa = otras.find((o) => msDe(o.fecha) < msDe(recPrevia.fecha) && contiene(o));
    costoTras[it.productoId] = hayPosterior || !previa ? null : contiene(previa).costoUnitario;
  });

  await db.runTransaction(async (tx) => {
    const recDoc = await tx.get(recRef);
    if (!recDoc.exists) throw new Error("La recepción ya no existe.");
    const r = recDoc.data();
    if (r.estado === "anulada") throw new Error("Esta recepción ya está anulada.");
    if (r.condicion === "credito" && (r.saldoPendiente || 0) < (r.total || 0)) {
      throw new Error("Esta factura a crédito ya tiene pagos aplicados. Anulá primero los pagos en Finanzas → Pagos a proveedores.");
    }

    const porProducto = {};
    (r.items || []).forEach((it) => { porProducto[it.productoId] = (porProducto[it.productoId] || 0) + it.cantidad; });
    const productoIds = Object.keys(porProducto);
    const productoRefs = productoIds.map((id) => db.collection("productos").doc(id));
    const productoDocs = await Promise.all(productoRefs.map((x) => tx.get(x)));
    const ordenRef = r.ordenCompraId ? db.collection("ordenesCompra").doc(r.ordenCompraId) : null;
    const ordenDoc = ordenRef ? await tx.get(ordenRef) : null;
    const contadorMovDoc = await tx.get(contadorMovRef);
    const paramsDoc = await tx.get(db.collection("parametros").doc("precios"));
    const paramsPrecios = mezclarParamsPrecios(paramsDoc.exists ? paramsDoc.data() : null);

    // La mercadería tiene que seguir en el depósito donde entró.
    productoDocs.forEach((pd, i) => {
      if (!pd.exists) return;
      const disponible = (pd.data().stockPorDeposito || {})[r.depositoId] || 0;
      if (disponible < porProducto[productoIds[i]]) {
        throw new Error(`No se puede anular: de "${pd.data().nombre}" ingresaron ${porProducto[productoIds[i]]} y en el depósito quedan ${disponible} (el resto ya salió por venta, traslado u otra salida).`);
      }
    });

    const ahora = firebase.firestore.FieldValue.serverTimestamp();
    let siguienteMov = contadorMovDoc.exists ? contadorMovDoc.data().ultimo || 0 : 0;
    productoDocs.forEach((pd, i) => {
      if (!pd.exists) return;
      const pid = productoIds[i];
      const pdata = pd.data();
      const stockPorDeposito = { ...(pdata.stockPorDeposito || {}) };
      stockPorDeposito[r.depositoId] = (stockPorDeposito[r.depositoId] || 0) - porProducto[pid];
      const stockTotal = Object.values(stockPorDeposito).reduce((a, b) => a + b, 0);
      const cambios = { stockPorDeposito, stockTotal, actualizadoEn: ahora };
      const costoNuevo = costoTras[pid];
      if (typeof costoNuevo === "number" && costoNuevo > 0 && pdata.costoUltimo !== costoNuevo) {
        cambios.costoUltimo = costoNuevo;
        Object.assign(cambios, aplicarPreciosAProducto(pdata, costoNuevo, paramsPrecios) || {});
      }
      tx.update(productoRefs[i], cambios);
      siguienteMov += 1;
      tx.set(db.collection("movimientosStock").doc(), {
        codigoMovimiento: "M-" + String(siguienteMov).padStart(6, "0"),
        tipo: "egreso",
        productoId: pid,
        depositoOrigenId: r.depositoId,
        depositoDestinoId: null,
        cantidad: porProducto[pid],
        motivo: `Anulación de recepción ${r.codigoRecepcion}`,
        recepcionId,
        codigoRecepcion: r.codigoRecepcion,
        usuarioId,
        usuarioNombre,
        fecha: ahora,
      });
    });
    tx.set(contadorMovRef, { ultimo: siguienteMov }, { merge: true });

    // Orden de compra: vuelve a quedar pendiente lo que se había recibido.
    if (ordenRef && ordenDoc && ordenDoc.exists) {
      const od = ordenDoc.data();
      const items = (od.items || []).map((x) => {
        const devuelto = (r.items || []).filter((it) => it.productoId === x.productoId).reduce((a, it) => a + it.cantidad, 0);
        return { ...x, cantidadRecibida: Math.max((x.cantidadRecibida || 0) - devuelto, 0) };
      });
      const cambiosOrden = { items, actualizadoEn: ahora };
      if (od.estado === "recibida" || od.estado === "parcial" || od.estado === "pendiente") {
        cambiosOrden.estado = items.some((x) => (x.cantidadRecibida || 0) > 0) ? "parcial" : "pendiente";
      }
      tx.update(ordenRef, cambiosOrden);
    }

    tx.update(recRef, {
      estado: "anulada",
      saldoPendiente: 0,
      motivoAnulacion: motivo,
      anuladaPorId: usuarioId,
      anuladaPorNombre: usuarioNombre,
      anuladaEn: ahora,
      actualizadoEn: ahora,
    });
  });
}

function formatoGs(n) {
  return "Gs. " + Math.round(Number(n) || 0).toLocaleString("es-PY");
}

function RecepcionForm({ proveedores, depositos, ordenes, onCancel, onCrear }) {
  const [ordenCompraId, setOrdenCompraId] = useState("");
  const [proveedorId, setProveedorId] = useState("");
  const [depositoId, setDepositoId] = useState("");
  const [numeroDocumento, setNumeroDocumento] = useState("");
  const [condicion, setCondicion] = useState("contado");
  const [fechaVencimiento, setFechaVencimiento] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [items, setItems] = useState([{ productoId: "", cantidad: "", costoUnitario: "" }]);
  const [costosSinIva, setCostosSinIva] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const productos = useColeccionSimple("productos");

  const cambiarItem = (i, campo, valor) =>
    setItems((arr) => arr.map((it, idx) => (idx === i ? { ...it, [campo]: valor } : it)));
  const agregarItem = () => setItems((arr) => [...arr, { productoId: "", cantidad: "", costoUnitario: "" }]);
  const quitarItem = (i) => setItems((arr) => arr.filter((_, idx) => idx !== i));

  // Cada línea: costo cargado, tasa de IVA del producto y costo con IVA (el que usa el sistema).
  const lineas = items.map((it) => {
    const p = productos.find((x) => x.id === it.productoId);
    const tasa = p ? tasaIvaDe(p) : 10;
    const cant = Number(it.cantidad) || 0;
    const conIva = costoConIvaRecepcion(it.costoUnitario, tasa, costosSinIva);
    const subCon = cant * conIva;
    const subSin = costosSinIva ? Math.round(cant * (Number(it.costoUnitario) || 0)) : Math.round(subCon / (1 + tasa / 100));
    return { tasa, conIva, subCon, subSin, hayProducto: !!p };
  });
  const totalForm = lineas.reduce((a, l) => a + l.subCon, 0);
  const totalSinIvaForm = lineas.reduce((a, l) => a + l.subSin, 0);

  const ordenesAbiertas = (ordenes || []).filter(
    (o) => (o.estado === "pendiente" || o.estado === "parcial") && (!proveedorId || o.proveedorId === proveedorId)
  );

  // Al elegir una orden, se precargan proveedor, depósito y lo que falta recibir.
  const elegirOrden = (id) => {
    setOrdenCompraId(id);
    if (!id) return;
    const o = (ordenes || []).find((x) => x.id === id);
    if (!o) return;
    setProveedorId(o.proveedorId);
    setDepositoId(o.depositoId);
    setCostosSinIva(false); // los costos de la orden ya incluyen IVA
    const pendientes = (o.items || [])
      .map((it) => ({
        productoId: it.productoId,
        cantidad: String(it.cantidad - (it.cantidadRecibida || 0)),
        costoUnitario: String(it.costoUnitario),
      }))
      .filter((it) => Number(it.cantidad) > 0);
    setItems(pendientes.length ? pendientes : [{ productoId: "", cantidad: "", costoUnitario: "" }]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!proveedorId) { setError("Elegí el proveedor."); return; }
    if (!depositoId) { setError("Elegí el depósito de destino."); return; }

    const itemsValidos = items.filter((it) => it.productoId && Number(it.cantidad) > 0);
    if (itemsValidos.length === 0) {
      setError("Agregá al menos un producto con cantidad mayor a 0.");
      return;
    }
    const ids = itemsValidos.map((it) => it.productoId);
    if (new Set(ids).size !== ids.length) {
      setError("Hay un producto repetido. Sumá las cantidades en una sola línea.");
      return;
    }
    if (itemsValidos.some((it) => it.costoUnitario === "" || Number(it.costoUnitario) < 0)) {
      setError("Cargá el costo unitario de cada producto (puede ser 0).");
      return;
    }

    setSaving(true);
    try {
      await onCrear({
        proveedorId, depositoId, numeroDocumento, observaciones,
        ordenCompraId: ordenCompraId || null,
        condicion, fechaVencimiento, costosSinIva,
        items: itemsValidos.map((it) => ({
          productoId: it.productoId,
          cantidad: Number(it.cantidad),
          costoUnitario: Number(it.costoUnitario),
        })),
      });
    } catch (err) {
      console.error(err);
      setError(err.message || "No se pudo registrar la recepción.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Nueva recepción</h1>
          <p>Registrá la mercadería que llega según la factura del proveedor. El stock se suma al depósito elegido.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        {error ? <div className="form-error">{error}</div> : null}

        <div className="card">
          <div className="card-body">
            <div className="form-grid-2">
              <div className="field">
                <label>Orden de compra (opcional)</label>
                <select value={ordenCompraId} onChange={(e) => elegirOrden(e.target.value)}>
                  <option value="">— Sin orden (recepción directa) —</option>
                  {ordenesAbiertas.map((o) => <option key={o.id} value={o.id}>{o.codigoOrden} · {o.proveedorNombre}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Proveedor</label>
                <select value={proveedorId} disabled={!!ordenCompraId} onChange={(e) => setProveedorId(e.target.value)}>
                  <option value="">— Elegir —</option>
                  {proveedores.filter((p) => p.activo !== false).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Depósito de destino</label>
                <select value={depositoId} disabled={!!ordenCompraId} onChange={(e) => setDepositoId(e.target.value)}>
                  <option value="">— Elegir —</option>
                  {depositos.filter((d) => d.activo !== false).map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                </select>
              </div>
              <div className="field">
                <label>N° de factura / documento del proveedor</label>
                <input value={numeroDocumento} onChange={(e) => setNumeroDocumento(e.target.value)} placeholder="Ej: 001-001-0001234" />
              </div>
              <div className="field">
                <label>Condición de pago</label>
                <select value={condicion} onChange={(e) => setCondicion(e.target.value)}>
                  <option value="contado">Contado (ya pagado)</option>
                  <option value="credito">Crédito (queda a pagar)</option>
                </select>
              </div>
              {condicion === "credito" ? (
                <div className="field">
                  <label>Fecha de vencimiento (opcional)</label>
                  <input type="date" value={fechaVencimiento} onChange={(e) => setFechaVencimiento(e.target.value)} />
                </div>
              ) : null}
              <div className="field">
                <label>Observaciones (opcional)</label>
                <input value={observaciones} onChange={(e) => setObservaciones(e.target.value)} />
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h3>Productos recibidos</h3></div>
          <div className="card-body">
            <div className="field" style={{ maxWidth: 360 }}>
              <label>Los costos de la factura se cargan…</label>
              <select value={costosSinIva ? "sin" : "con"} disabled={!!ordenCompraId} onChange={(e) => setCostosSinIva(e.target.value === "sin")}>
                <option value="con">Con IVA incluido</option>
                <option value="sin">Sin IVA (se le suma el IVA de cada producto)</option>
              </select>
              <p style={{ fontSize: 11.5, color: "var(--color-text-faint)", margin: "4px 0 0" }}>
                {ordenCompraId
                  ? "Los costos de la orden de compra ya incluyen IVA."
                  : "El sistema guarda siempre el costo con IVA y con ese costo calcula los precios de venta según la política de precios."}
              </p>
            </div>
            {items.map((it, i) => (
              <div key={i} className="recepcion-item">
                <div style={{ flex: 1, minWidth: 220 }}>
                  <ProductoPicker
                    productos={productos}
                    value={it.productoId}
                    onChange={(id) => cambiarItem(i, "productoId", id)}
                  />
                </div>
                <input
                  type="number" min="1" step="1" placeholder="Cantidad" style={{ width: 100 }}
                  value={it.cantidad} onChange={(e) => cambiarItem(i, "cantidad", e.target.value)}
                />
                <input
                  type="number" min="0" step="1" placeholder={costosSinIva ? "Costo sin IVA (Gs.)" : "Costo con IVA (Gs.)"} style={{ width: 185 }}
                  value={it.costoUnitario} onChange={(e) => cambiarItem(i, "costoUnitario", e.target.value)}
                />
                <span style={{ width: 150, textAlign: "right", fontSize: 13 }}>
                  {formatoGs(lineas[i].subCon)}
                  {costosSinIva && it.productoId && it.costoUnitario !== "" ? (
                    <small style={{ display: "block", color: "var(--color-text-soft)" }}>
                      c/IVA {formatoGs(lineas[i].conIva)} · {lineas[i].tasa === 0 ? "exenta" : "IVA " + lineas[i].tasa + " %"}
                    </small>
                  ) : null}
                </span>
                <button type="button" className="icon-btn" onClick={() => quitarItem(i)} disabled={items.length === 1}>
                  Quitar
                </button>
              </div>
            ))}
            {ordenCompraId ? (
              <p style={{ fontSize: 12.5, color: "var(--color-text-soft)", margin: 0 }}>
                Cantidades precargadas con lo que falta recibir de la orden. Si llegó menos, bajá la cantidad (quedará recepción parcial) o quitá la línea.
              </p>
            ) : (
              <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={agregarItem}>
                + Agregar producto
              </button>
            )}
            <div style={{ textAlign: "right", marginTop: 16 }}>
              <div style={{ fontSize: 13, color: "var(--color-text-soft)" }}>Subtotal sin IVA: {formatoGs(totalSinIvaForm)}</div>
              <div style={{ fontSize: 13, color: "var(--color-text-soft)" }}>IVA: {formatoGs(totalForm - totalSinIvaForm)}</div>
              <div style={{ fontWeight: 600 }}>Total con IVA: {formatoGs(totalForm)}</div>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={onCancel}>Cancelar</button>
          <button type="submit" className="btn btn-primary" style={{ width: "auto" }} disabled={saving}>
            {saving ? "Guardando..." : "Confirmar recepción"}
          </button>
        </div>
      </form>
    </div>
  );
}

function RecepcionMercaderiaPage({ currentUid, currentUserName, role }) {
  const [recepciones, setRecepciones] = useState([]);
  const [anulando, setAnulando] = useState(null);
  const puedeAnular = hasActionAccess(role, "compras.anular_recepcion");
  const [loading, setLoading] = useState(true);
  const [creando, setCreando] = useState(false);
  const [verDetalle, setVerDetalle] = useState(null);
  const [toast, setToast] = useState("");
  // Filtros (v0.31.0)
  const [fBusca, setFBusca] = useState("");
  const [fProveedor, setFProveedor] = useState("");
  const [fDeposito, setFDeposito] = useState("");
  const [fPago, setFPago] = useState("");
  const [fEstado, setFEstado] = useState("");
  const [fDesde, setFDesde] = useState("");
  const [fHasta, setFHasta] = useState("");

  const proveedores = useColeccionSimple("proveedores");
  const depositos = useColeccionSimple("depositos");
  const [ordenes, setOrdenes] = useState([]);

  useEffect(() => {
    const unsub = db.collection("ordenesCompra").orderBy("fecha", "desc").limit(200).onSnapshot(
      (snap) => setOrdenes(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error(err)
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = db.collection("recepciones").orderBy("fecha", "desc").limit(400).onSnapshot(
      (snap) => {
        setRecepciones(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => { console.error(err); setLoading(false); }
    );
    return () => unsub();
  }, []);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(""), 3000); };
  const nombreDeposito = (id) => (depositos.find((d) => d.id === id) || {}).nombre || "—";

  const hayFiltros = !!(fBusca || fProveedor || fDeposito || fPago || fEstado || fDesde || fHasta);
  const limpiarFiltros = () => { setFBusca(""); setFProveedor(""); setFDeposito(""); setFPago(""); setFEstado(""); setFDesde(""); setFHasta(""); };
  const visibles = recepciones.filter((r) => {
    if (fProveedor && r.proveedorId !== fProveedor) return false;
    if (fDeposito && r.depositoId !== fDeposito) return false;
    const anulada = r.estado === "anulada";
    if (fEstado === "vigente" && anulada) return false;
    if (fEstado === "anulada" && !anulada) return false;
    if (fPago === "contado" && r.condicion === "credito") return false;
    if (fPago === "credito" && r.condicion !== "credito") return false;
    if (fPago === "pendiente" && !(r.condicion === "credito" && !anulada && (r.saldoPendiente || 0) > 0)) return false;
    if (fPago === "pagada" && !(r.condicion === "credito" && !anulada && (r.saldoPendiente || 0) === 0)) return false;
    if (fDesde || fHasta) {
      const f = r.fecha && r.fecha.toDate ? r.fecha.toDate() : null;
      if (!f) return false;
      const dia = isoLocal(f);
      if (fDesde && dia < fDesde) return false;
      if (fHasta && dia > fHasta) return false;
    }
    if (fBusca) {
      const q = fBusca.trim().toLowerCase();
      const texto = [r.codigoRecepcion, r.numeroDocumento, r.codigoOrdenCompra, r.proveedorNombre, r.observaciones]
        .concat((r.items || []).map((it) => it.nombreProducto)).filter(Boolean).join(" ").toLowerCase();
      if (!texto.includes(q)) return false;
    }
    return true;
  });
  const totalVisible = visibles.filter((r) => r.estado !== "anulada").reduce((a, r) => a + (r.total || 0), 0);

  const handleCrear = async (datos) => {
    await crearRecepcionMercaderia({ ...datos, usuarioId: currentUid, usuarioNombre: currentUserName });
    showToast("Recepción registrada. El stock ya se actualizó.");
    setCreando(false);
  };

  const handleAnular = async (motivo) => {
    await anularRecepcion({ recepcionId: anulando.id, motivo, usuarioId: currentUid, usuarioNombre: currentUserName });
    setAnulando(null);
    setVerDetalle(null);
    showToast("Recepción anulada. El stock fue revertido.");
  };

  if (creando) {
    return (
      <RecepcionForm
        proveedores={proveedores}
        depositos={depositos}
        ordenes={ordenes}
        onCancel={() => setCreando(false)}
        onCrear={handleCrear}
      />
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Recepción de mercadería</h1>
          <p>Ingreso de mercadería contra la factura del proveedor. Suma stock al depósito y deja el historial en Movimientos de stock.</p>
        </div>
        <button className="btn btn-primary" style={{ width: "auto" }} onClick={() => setCreando(true)}>
          + Nueva recepción
        </button>
      </div>

      <div className="card">
        <div className="card-body" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}>
          <div className="field" style={{ marginBottom: 0, flex: "2 1 220px" }}>
            <label>Buscar</label>
            <input value={fBusca} onChange={(e) => setFBusca(e.target.value)} placeholder="Código, factura, orden, proveedor o producto" />
          </div>
          <div className="field" style={{ marginBottom: 0, flex: "1 1 170px" }}>
            <label>Proveedor</label>
            <select value={fProveedor} onChange={(e) => setFProveedor(e.target.value)}>
              <option value="">Todos</option>
              {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0, flex: "1 1 150px" }}>
            <label>Depósito</label>
            <select value={fDeposito} onChange={(e) => setFDeposito(e.target.value)}>
              <option value="">Todos</option>
              {depositos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Pago</label>
            <select value={fPago} onChange={(e) => setFPago(e.target.value)}>
              <option value="">Todos</option>
              <option value="contado">Contado</option>
              <option value="credito">Crédito (todas)</option>
              <option value="pendiente">Crédito con saldo</option>
              <option value="pagada">Crédito pagado</option>
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Estado</label>
            <select value={fEstado} onChange={(e) => setFEstado(e.target.value)}>
              <option value="">Todas</option>
              <option value="vigente">Vigentes</option>
              <option value="anulada">Anuladas</option>
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}><label>Desde</label><input type="date" value={fDesde} onChange={(e) => setFDesde(e.target.value)} /></div>
          <div className="field" style={{ marginBottom: 0 }}><label>Hasta</label><input type="date" value={fHasta} onChange={(e) => setFHasta(e.target.value)} /></div>
          {hayFiltros ? <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={limpiarFiltros}>Limpiar filtros</button> : null}
        </div>
        <div style={{ padding: "0 20px 12px", fontSize: 12.5, color: "var(--color-text-soft)" }}>
          {visibles.length} de {recepciones.length} recepciones · Total de las vigentes: {formatoGs(totalVisible)}
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Recepción</th>
                <th>Fecha</th>
                <th>Proveedor</th>
                <th>Factura</th>
                <th>Orden</th>
                <th>Depósito</th>
                <th>Ítems</th>
                <th>Total</th>
                <th>Pago</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={10}>Cargando...</td></tr>
              ) : recepciones.length === 0 ? (
                <tr><td colSpan={10} style={{ color: "var(--color-text-soft)" }}>
                  Todavía no hay recepciones. Cargá primero un proveedor y un depósito, y luego usá "+ Nueva recepción".
                </td></tr>
              ) : visibles.length === 0 ? (
                <tr><td colSpan={10} style={{ color: "var(--color-text-soft)" }}>No hay recepciones con estos filtros.</td></tr>
              ) : visibles.map((r) => (
                <tr key={r.id} style={r.estado === "anulada" ? { opacity: 0.6 } : undefined}>
                  <td>{r.codigoRecepcion}{r.estado === "anulada" ? <span className="status-pill inactive" style={{ marginLeft: 8 }}>Anulada</span> : null}</td>
                  <td>{r.fecha && r.fecha.toDate ? r.fecha.toDate().toLocaleString("es-PY") : "—"}</td>
                  <td>{r.proveedorNombre || "—"}</td>
                  <td>{r.numeroDocumento || "—"}</td>
                  <td>{r.codigoOrdenCompra || "—"}</td>
                  <td>{nombreDeposito(r.depositoId)}</td>
                  <td>{r.totalItems}</td>
                  <td>{formatoGs(r.total)}</td>
                  <td style={{ whiteSpace: "normal", minWidth: 120 }}>{r.estado === "anulada" ? (r.condicion === "credito" ? "Crédito" : "Contado") : r.condicion === "credito" ? `Crédito (saldo ${formatoGs(r.saldoPendiente)})` : "Contado"}</td>
                  <td>
                    <div className="row-actions">
                      <button className="icon-btn" onClick={() => setVerDetalle(r)}>Ver ítems</button>
                      {puedeAnular && r.estado !== "anulada" ? <button className="icon-btn" onClick={() => setAnulando(r)}>Anular</button> : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {verDetalle ? (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setVerDetalle(null); }}>
          <div className="modal">
            <div className="modal-header">
              <h3>Detalle de {verDetalle.codigoRecepcion}</h3>
              <button type="button" className="modal-close" onClick={() => setVerDetalle(null)}>×</button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 12.5, color: "var(--color-text-soft)", marginTop: 0 }}>
                {verDetalle.proveedorNombre} → {nombreDeposito(verDetalle.depositoId)}
                {verDetalle.numeroDocumento ? ` · Factura ${verDetalle.numeroDocumento}` : ""}
              </p>
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr><th>Producto</th><th>Cant.</th><th>Costo unit. (con IVA)</th><th>Subtotal</th></tr></thead>
                  <tbody>
                    {(verDetalle.items || []).map((it, i) => (
                      <tr key={i}>
                        <td>{it.nombreProducto}</td>
                        <td>{it.cantidad}</td>
                        <td>{formatoGs(it.costoUnitario)}{it.costoIngresado != null && verDetalle.costosSinIva ? <small style={{ display: "block", color: "var(--color-text-soft)" }}>cargado {formatoGs(it.costoIngresado)} sin IVA</small> : null}</td>
                        <td>{formatoGs(it.subtotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {verDetalle.totalSinIva != null ? (
                <div style={{ textAlign: "right", fontSize: 13, color: "var(--color-text-soft)" }}>
                  <div>Subtotal sin IVA: {formatoGs(verDetalle.totalSinIva)}</div>
                  <div>IVA: {formatoGs(verDetalle.totalIva)}</div>
                </div>
              ) : null}
              <p style={{ textAlign: "right", fontWeight: 600 }}>Total{verDetalle.totalSinIva != null ? " con IVA" : ""}: {formatoGs(verDetalle.total)}</p>
              {verDetalle.costosSinIva ? (
                <p style={{ fontSize: 12.5, color: "var(--color-text-soft)", margin: "0 0 8px" }}>
                  Los costos se cargaron sin IVA; el sistema les sumó el IVA de cada producto.
                </p>
              ) : null}
              {verDetalle.estado === "anulada" ? (
                <p style={{ fontSize: 13, color: "var(--color-danger)", margin: 0 }}>
                  Anulada por {verDetalle.anuladaPorNombre || "—"}{verDetalle.anuladaEn && verDetalle.anuladaEn.toDate ? ` el ${verDetalle.anuladaEn.toDate().toLocaleString("es-PY")}` : ""}. Motivo: {verDetalle.motivoAnulacion}
                </p>
              ) : null}
            </div>
            <div className="modal-footer">
              {puedeAnular && verDetalle.estado !== "anulada" ? <button type="button" className="btn btn-secondary" onClick={() => setAnulando(verDetalle)}>Anular recepción</button> : null}
              <button type="button" className="btn btn-secondary" onClick={() => setVerDetalle(null)}>Cerrar</button>
            </div>
          </div>
        </div>
      ) : null}

      {anulando ? (
        <AnularDocumentoModal
          titulo={`Anular ${anulando.codigoRecepcion}`}
          resumen={`${anulando.proveedorNombre || "Proveedor"} · ${formatoGs(anulando.total)} · ${anulando.totalItems} ítem(s)`}
          aviso="Se saca del depósito la mercadería que ingresó con esta recepción, se restituye el costo anterior de los productos (y sus precios automáticos) y, si venía de una orden de compra, la orden vuelve a quedar pendiente. No se puede anular si la mercadería ya salió del depósito o si la factura a crédito ya tiene pagos."
          onClose={() => setAnulando(null)}
          onConfirmar={handleAnular}
        />
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Compras · Órdenes de compra                                          */
/* Pedido al proveedor. No mueve stock: el stock entra recién cuando    */
/* se registra una Recepción vinculada (total o parcial).               */
/* Estados: pendiente → parcial → recibida, o anulada.                  */
/* ------------------------------------------------------------------ */

const ESTADOS_OC = {
  pendiente: "Pendiente",
  parcial: "Recibida parcial",
  recibida: "Recibida",
  anulada: "Anulada",
};

async function crearOrdenCompra({
  proveedorId, depositoId, fechaEsperada, observaciones, items, usuarioId, usuarioNombre,
}) {
  const contadorRef = db.collection("contadores").doc("ordenesCompra");
  const ordenRef = db.collection("ordenesCompra").doc();
  const proveedorRef = db.collection("proveedores").doc(proveedorId);
  const productoRefs = items.map((it) => db.collection("productos").doc(it.productoId));

  await db.runTransaction(async (tx) => {
    const proveedorDoc = await tx.get(proveedorRef);
    const productoDocs = await Promise.all(productoRefs.map((ref) => tx.get(ref)));
    const contadorDoc = await tx.get(contadorRef);

    if (!proveedorDoc.exists) throw new Error("El proveedor ya no existe.");
    const siguiente = (contadorDoc.exists ? contadorDoc.data().ultimo || 0 : 0) + 1;
    const codigoOrden = "OC-" + String(siguiente).padStart(6, "0");

    let total = 0;
    const itemsGuardados = items.map((it, idx) => {
      if (!productoDocs[idx].exists) throw new Error("Uno de los productos ya no existe.");
      const subtotal = it.cantidad * it.costoUnitario;
      total += subtotal;
      return {
        productoId: it.productoId,
        nombreProducto: productoDocs[idx].data().nombre,
        cantidad: it.cantidad,
        costoUnitario: it.costoUnitario,
        subtotal,
        cantidadRecibida: 0,
      };
    });

    tx.set(contadorRef, { ultimo: siguiente }, { merge: true });
    tx.set(ordenRef, {
      codigoOrden,
      proveedorId,
      proveedorNombre: proveedorDoc.data().nombre,
      depositoId,
      fechaEsperada: fechaEsperada || null,
      observaciones: observaciones || null,
      estado: "pendiente",
      items: itemsGuardados,
      totalItems: itemsGuardados.length,
      total,
      usuarioId,
      usuarioNombre,
      fecha: firebase.firestore.FieldValue.serverTimestamp(),
    });
  });
}

async function anularOrdenCompra(ordenId) {
  const ref = db.collection("ordenesCompra").doc(ordenId);
  await db.runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    if (!doc.exists) throw new Error("La orden ya no existe.");
    if (doc.data().estado !== "pendiente") {
      throw new Error("Solo se puede anular una orden que no recibió mercadería.");
    }
    tx.update(ref, { estado: "anulada", actualizadoEn: firebase.firestore.FieldValue.serverTimestamp() });
  });
}

function OrdenCompraForm({ proveedores, depositos, onCancel, onCrear }) {
  const [proveedorId, setProveedorId] = useState("");
  const [depositoId, setDepositoId] = useState("");
  const [fechaEsperada, setFechaEsperada] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [items, setItems] = useState([{ productoId: "", cantidad: "", costoUnitario: "" }]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const productos = useColeccionSimple("productos");

  const cambiarItem = (i, campo, valor) =>
    setItems((arr) => arr.map((it, idx) => (idx === i ? { ...it, [campo]: valor } : it)));
  const agregarItem = () => setItems((arr) => [...arr, { productoId: "", cantidad: "", costoUnitario: "" }]);
  const quitarItem = (i) => setItems((arr) => arr.filter((_, idx) => idx !== i));

  // Sugiere el último costo conocido al elegir el producto.
  const elegirProducto = (i, id) => {
    const p = productos.find((x) => x.id === id);
    setItems((arr) => arr.map((it, idx) => {
      if (idx !== i) return it;
      const sugerido = it.costoUnitario === "" && p && p.costoUltimo != null ? String(p.costoUltimo) : it.costoUnitario;
      return { ...it, productoId: id, costoUnitario: sugerido };
    }));
  };

  const totalForm = items.reduce((acc, it) => acc + (Number(it.cantidad) || 0) * (Number(it.costoUnitario) || 0), 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!proveedorId) { setError("Elegí el proveedor."); return; }
    if (!depositoId) { setError("Elegí el depósito de destino."); return; }
    const itemsValidos = items.filter((it) => it.productoId && Number(it.cantidad) > 0);
    if (itemsValidos.length === 0) { setError("Agregá al menos un producto con cantidad mayor a 0."); return; }
    const ids = itemsValidos.map((it) => it.productoId);
    if (new Set(ids).size !== ids.length) { setError("Hay un producto repetido. Sumá las cantidades en una sola línea."); return; }
    if (itemsValidos.some((it) => it.costoUnitario === "" || Number(it.costoUnitario) < 0)) {
      setError("Cargá el costo unitario de cada producto (puede ser 0).");
      return;
    }
    setSaving(true);
    try {
      await onCrear({
        proveedorId, depositoId, fechaEsperada, observaciones,
        items: itemsValidos.map((it) => ({
          productoId: it.productoId,
          cantidad: Number(it.cantidad),
          costoUnitario: Number(it.costoUnitario),
        })),
      });
    } catch (err) {
      console.error(err);
      setError(err.message || "No se pudo crear la orden.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Nueva orden de compra</h1>
          <p>Pedido al proveedor. No modifica el stock hasta que se registre la recepción.</p>
        </div>
      </div>
      <form onSubmit={handleSubmit}>
        {error ? <div className="form-error">{error}</div> : null}
        <div className="card">
          <div className="card-body">
            <div className="form-grid-2">
              <div className="field">
                <label>Proveedor</label>
                <select value={proveedorId} onChange={(e) => setProveedorId(e.target.value)}>
                  <option value="">— Elegir —</option>
                  {proveedores.filter((p) => p.activo !== false).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Depósito de destino</label>
                <select value={depositoId} onChange={(e) => setDepositoId(e.target.value)}>
                  <option value="">— Elegir —</option>
                  {depositos.filter((d) => d.activo !== false).map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Fecha estimada de entrega (opcional)</label>
                <input type="date" value={fechaEsperada} onChange={(e) => setFechaEsperada(e.target.value)} />
              </div>
              <div className="field">
                <label>Observaciones (opcional)</label>
                <input value={observaciones} onChange={(e) => setObservaciones(e.target.value)} />
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h3>Productos pedidos</h3></div>
          <div className="card-body">
            {items.map((it, i) => (
              <div key={i} className="recepcion-item">
                <div style={{ flex: 1, minWidth: 220 }}>
                  <ProductoPicker productos={productos} value={it.productoId} onChange={(id) => elegirProducto(i, id)} />
                </div>
                <input type="number" min="1" step="1" placeholder="Cantidad" style={{ width: 100 }}
                  value={it.cantidad} onChange={(e) => cambiarItem(i, "cantidad", e.target.value)} />
                <input type="number" min="0" step="1" placeholder="Costo unit. (Gs.)" style={{ width: 150 }}
                  value={it.costoUnitario} onChange={(e) => cambiarItem(i, "costoUnitario", e.target.value)} />
                <span style={{ width: 130, textAlign: "right", fontSize: 13 }}>
                  {formatoGs((Number(it.cantidad) || 0) * (Number(it.costoUnitario) || 0))}
                </span>
                <button type="button" className="icon-btn" onClick={() => quitarItem(i)} disabled={items.length === 1}>Quitar</button>
              </div>
            ))}
            <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={agregarItem}>+ Agregar producto</button>
            <p style={{ textAlign: "right", fontWeight: 600, marginTop: 16, marginBottom: 0 }}>Total: {formatoGs(totalForm)}</p>
          </div>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={onCancel}>Cancelar</button>
          <button type="submit" className="btn btn-primary" style={{ width: "auto" }} disabled={saving}>
            {saving ? "Guardando..." : "Crear orden"}
          </button>
        </div>
      </form>
    </div>
  );
}

function OrdenesCompraPage({ currentUid, currentUserName }) {
  const [ordenes, setOrdenes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creando, setCreando] = useState(false);
  const [verDetalle, setVerDetalle] = useState(null);
  const [filtroEstado, setFiltroEstado] = useState("");
  const [toast, setToast] = useState("");

  const proveedores = useColeccionSimple("proveedores");
  const depositos = useColeccionSimple("depositos");

  useEffect(() => {
    const unsub = db.collection("ordenesCompra").orderBy("fecha", "desc").limit(200).onSnapshot(
      (snap) => {
        setOrdenes(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => { console.error(err); setLoading(false); }
    );
    return () => unsub();
  }, []);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(""), 3500); };
  const nombreDeposito = (id) => (depositos.find((d) => d.id === id) || {}).nombre || "—";

  const handleCrear = async (datos) => {
    await crearOrdenCompra({ ...datos, usuarioId: currentUid, usuarioNombre: currentUserName });
    showToast("Orden de compra creada.");
    setCreando(false);
  };

  const handleAnular = async (o) => {
    if (!window.confirm(`¿Anular la orden ${o.codigoOrden}?`)) return;
    try {
      await anularOrdenCompra(o.id);
      setVerDetalle(null);
      showToast("Orden anulada.");
    } catch (err) {
      console.error(err);
      showToast(err.message || "No se pudo anular.");
    }
  };

  if (creando) {
    return <OrdenCompraForm proveedores={proveedores} depositos={depositos} onCancel={() => setCreando(false)} onCrear={handleCrear} />;
  }

  const visibles = filtroEstado ? ordenes.filter((o) => o.estado === filtroEstado) : ordenes;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Órdenes de compra</h1>
          <p>Pedidos a proveedores. Al llegar la mercadería, se vinculan desde Recepción de mercadería.</p>
        </div>
        <button className="btn btn-primary" style={{ width: "auto" }} onClick={() => setCreando(true)}>+ Nueva orden</button>
      </div>

      <div className="card">
        <div className="card-body" style={{ paddingBottom: 0 }}>
          <div className="field" style={{ maxWidth: 240 }}>
            <label>Estado</label>
            <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
              <option value="">Todos</option>
              {Object.entries(ESTADOS_OC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Orden</th><th>Fecha</th><th>Proveedor</th><th>Depósito</th>
                <th>Entrega est.</th><th>Total</th><th>Estado</th><th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8}>Cargando...</td></tr>
              ) : visibles.length === 0 ? (
                <tr><td colSpan={8} style={{ color: "var(--color-text-soft)" }}>No hay órdenes para mostrar.</td></tr>
              ) : visibles.map((o) => (
                <tr key={o.id}>
                  <td>{o.codigoOrden}</td>
                  <td>{o.fecha && o.fecha.toDate ? o.fecha.toDate().toLocaleDateString("es-PY") : "—"}</td>
                  <td>{o.proveedorNombre || "—"}</td>
                  <td>{nombreDeposito(o.depositoId)}</td>
                  <td>{o.fechaEsperada || "—"}</td>
                  <td>{formatoGs(o.total)}</td>
                  <td><span className={"oc-estado oc-" + o.estado}>{ESTADOS_OC[o.estado] || o.estado}</span></td>
                  <td><button className="icon-btn" onClick={() => setVerDetalle(o)}>Ver</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {verDetalle ? (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setVerDetalle(null); }}>
          <div className="modal">
            <div className="modal-header">
              <h3>{verDetalle.codigoOrden}</h3>
              <button type="button" className="modal-close" onClick={() => setVerDetalle(null)}>×</button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 12.5, color: "var(--color-text-soft)", marginTop: 0 }}>
                {verDetalle.proveedorNombre} → {nombreDeposito(verDetalle.depositoId)} · {ESTADOS_OC[verDetalle.estado]}
                {verDetalle.observaciones ? ` · ${verDetalle.observaciones}` : ""}
              </p>
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr><th>Producto</th><th>Pedido</th><th>Recibido</th><th>Costo unit.</th><th>Subtotal</th></tr></thead>
                  <tbody>
                    {(verDetalle.items || []).map((it, i) => (
                      <tr key={i}>
                        <td>{it.nombreProducto}</td>
                        <td>{it.cantidad}</td>
                        <td>{it.cantidadRecibida || 0}</td>
                        <td>{formatoGs(it.costoUnitario)}</td>
                        <td>{formatoGs(it.subtotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p style={{ textAlign: "right", fontWeight: 600 }}>Total: {formatoGs(verDetalle.total)}</p>
            </div>
            <div className="modal-footer">
              {verDetalle.estado === "pendiente" ? (
                <button type="button" className="btn btn-secondary" onClick={() => handleAnular(verDetalle)}>Anular orden</button>
              ) : null}
              <button type="button" className="btn btn-secondary" onClick={() => setVerDetalle(null)}>Cerrar</button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Facturación / POS · Punto de venta, Ventas y Clientes                */
/* El comprobante por ahora es un ticket interno (V-000001). La         */
/* factura electrónica SIFEN se activa después: el documento de venta   */
/* ya trae `fiscal: null` y `cajaId: null` reservados.                  */
/* ------------------------------------------------------------------ */

const METODOS_PAGO = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
  credito: "Crédito (a cobrar)",
};

/** Tasa de IVA del producto (10 si todavía no se cargó). 0 = exenta. */
function tasaIvaDe(producto) {
  const t = producto && producto.tasaIva;
  return t === 0 || t === 5 || t === 10 ? t : 10;
}

/**
 * Liquidación del IVA de una venta. Los precios del cliente final ya incluyen IVA; los ítems con `sinIva` (revendedores) no.
 * El descuento se reparte proporcionalmente entre los ítems y el IVA se
 * calcula sobre el neto de cada tasa (10% -> neto/11, 5% -> neto/21).
 */
function calcularLiquidacionIva(items, descuento) {
  const subtotal = items.reduce((a, it) => a + (it.subtotal || 0), 0);
  const desc = Math.min(Math.max(Math.round(Number(descuento) || 0), 0), subtotal);
  let repartido = 0;
  const netoPorTasa = { 0: 0, 5: 0, 10: 0 };
  let sinIva = 0; // v0.29.1: ítems a precio de revendedor (el precio no incluye IVA)
  items.forEach((it, i) => {
    const tasa = it.ivaTasa === 0 || it.ivaTasa === 5 ? it.ivaTasa : 10;
    const parte = i === items.length - 1 ? desc - repartido : Math.floor(subtotal ? (desc * it.subtotal) / subtotal : 0);
    repartido += parte;
    if (it.sinIva) sinIva += (it.subtotal || 0) - parte;
    else netoPorTasa[tasa] += (it.subtotal || 0) - parte;
  });
  const iva10 = Math.round(netoPorTasa[10] / 11);
  const iva5 = Math.round(netoPorTasa[5] / 21);
  return {
    exenta: netoPorTasa[0],
    gravada5: netoPorTasa[5] - iva5,
    iva5,
    gravada10: netoPorTasa[10] - iva10,
    iva10,
    sinIva,
    totalIva: iva5 + iva10,
  };
}

/** Precio unitario según el tipo de cliente (final, revendedor minorista o mayorista). */
function precioUnitarioPara(producto, cantidad, tipoCliente) {
  const tipo = TIPOS_CLIENTE[tipoCliente] ? tipoCliente : "final";
  const ef = preciosEfectivosProducto(producto);
  const precio = ef[tipo] != null ? ef[tipo] : ef.final;
  return precio != null ? { precio, tipoPrecio: tipo } : { precio: null, tipoPrecio: null };
}

async function registrarVenta({
  depositoId, clienteId, vendedorId, items, descuento, pagos, usuarioId, usuarioNombre,
}) {
  const ids = items.map((it) => it.productoId);
  if (new Set(ids).size !== ids.length) throw new Error("Hay un producto repetido en el carrito.");

  const contadorVentaRef = db.collection("contadores").doc("ventas");
  const contadorMovRef = db.collection("contadores").doc("movimientosStock");
  const ventaRef = db.collection("ventas").doc();
  const clienteRef = clienteId ? db.collection("clientes").doc(clienteId) : null;
  const vendedorRef = vendedorId ? db.collection("vendedores").doc(vendedorId) : null;
  const productoRefs = items.map((it) => db.collection("productos").doc(it.productoId));
  let resultado = null;

  await db.runTransaction(async (tx) => {
    // Lecturas primero.
    const clienteDoc = clienteRef ? await tx.get(clienteRef) : null;
    const vendedorDoc = vendedorRef ? await tx.get(vendedorRef) : null;
    const productoDocs = await Promise.all(productoRefs.map((ref) => tx.get(ref)));
    const contadorVentaDoc = await tx.get(contadorVentaRef);
    const contadorMovDoc = await tx.get(contadorMovRef);

    if (clienteRef && !clienteDoc.exists) throw new Error("El cliente ya no existe.");
    const tipoClienteVenta = clienteDoc && clienteDoc.exists ? (clienteDoc.data().tipoCliente || "final") : "final";
    if (vendedorRef && !vendedorDoc.exists) throw new Error("El vendedor ya no existe.");
    if (vendedorRef && vendedorDoc.data().activo === false) throw new Error("El vendedor elegido está inactivo.");

    const siguienteVenta = (contadorVentaDoc.exists ? contadorVentaDoc.data().ultimo || 0 : 0) + 1;
    let siguienteMov = contadorMovDoc.exists ? contadorMovDoc.data().ultimo || 0 : 0;
    const codigoVenta = "V-" + String(siguienteVenta).padStart(6, "0");

    let subtotal = 0;
    const itemsGuardados = [];
    const updates = [];

    items.forEach((it, idx) => {
      const doc = productoDocs[idx];
      if (!doc.exists) throw new Error("Uno de los productos ya no existe.");
      const p = doc.data();
      if (p.activo === false) throw new Error(`"${p.nombre}" está inactivo.`);
      const { precio, tipoPrecio } = precioUnitarioPara(p, it.cantidad, tipoClienteVenta);
      if (precio == null) throw new Error(`"${p.nombre}" no tiene precio cargado.`);

      const stockPorDeposito = { ...(p.stockPorDeposito || {}) };
      const actual = stockPorDeposito[depositoId] || 0;
      if (actual < it.cantidad) {
        throw new Error(`Stock insuficiente de "${p.nombre}" (hay ${actual}, se pidió ${it.cantidad}).`);
      }
      stockPorDeposito[depositoId] = actual - it.cantidad;
      const stockTotal = Object.values(stockPorDeposito).reduce((a, b) => a + b, 0);

      const sub = precio * it.cantidad;
      subtotal += sub;
      itemsGuardados.push({
        productoId: it.productoId,
        codigoInterno: p.codigoInterno || null,
        nombreProducto: p.nombre,
        cantidad: it.cantidad,
        precioUnitario: precio,
        tipoPrecio,
        subtotal: sub,
        ivaTasa: tasaIvaDe(p),
        sinIva: tipoPrecio !== "final", // v0.29.1: precio de revendedor, sin IVA
      });
      updates.push({ ref: productoRefs[idx], stockPorDeposito, stockTotal, productoId: it.productoId, cantidad: it.cantidad });
    });

    const desc = Math.min(Math.max(Math.round(Number(descuento) || 0), 0), subtotal);
    const total = subtotal - desc;

    const pagosGuardados = pagos
      .filter((x) => Number(x.monto) > 0)
      .map((x) => ({ metodo: x.metodo, monto: Math.round(Number(x.monto)) }));
    const sumaPagos = pagosGuardados.reduce((a, x) => a + x.monto, 0);
    if (sumaPagos !== total) {
      throw new Error(`Los pagos (${sumaPagos.toLocaleString("es-PY")}) no coinciden con el total (${total.toLocaleString("es-PY")}).`);
    }
    const credito = pagosGuardados.filter((x) => x.metodo === "credito").reduce((a, x) => a + x.monto, 0);
    if (credito > 0 && !clienteRef) throw new Error("Una venta a crédito necesita un cliente (no puede ser consumidor final).");

    updates.forEach((u) => {
      tx.update(u.ref, {
        stockPorDeposito: u.stockPorDeposito,
        stockTotal: u.stockTotal,
        actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
      });
      siguienteMov += 1;
      tx.set(db.collection("movimientosStock").doc(), {
        codigoMovimiento: "M-" + String(siguienteMov).padStart(6, "0"),
        tipo: "egreso",
        productoId: u.productoId,
        depositoOrigenId: depositoId,
        depositoDestinoId: null,
        cantidad: u.cantidad,
        motivo: `Venta ${codigoVenta}`,
        ventaId: ventaRef.id,
        codigoVenta,
        usuarioId,
        usuarioNombre,
        fecha: firebase.firestore.FieldValue.serverTimestamp(),
      });
    });

    if (clienteRef && credito > 0) {
      tx.update(clienteRef, {
        saldoPendiente: (clienteDoc.data().saldoPendiente || 0) + credito,
        actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
      });
    }

    const cd = clienteDoc ? clienteDoc.data() : null;
    const venta = {
      codigoVenta,
      comprobante: { tipo: "ticket", numero: codigoVenta },
      fiscal: null,   // reservado: datos SIFEN (CDC, timbrado, etc.)
      cajaId: null,   // reservado: control de cajas
      depositoId,
      clienteId: clienteId || null,
      clienteNombre: cd ? cd.nombre : "Consumidor final",
      clienteDocumento: cd ? (cd.ruc || null) : null,
      tipoCliente: tipoClienteVenta,
      vendedorId: vendedorRef ? vendedorId : null,
      vendedorNombre: vendedorRef ? vendedorDoc.data().nombre : null,
      comisionPct: vendedorRef ? (Number(vendedorDoc.data().comisionPct) || 0) : null,
      items: itemsGuardados,
      totalItems: itemsGuardados.length,
      subtotal,
      descuento: desc,
      total,
      liquidacionIva: calcularLiquidacionIva(itemsGuardados, desc),
      pagos: pagosGuardados,
      condicion: credito > 0 ? "credito" : "contado",
      saldoPendiente: credito,
      estado: "emitida",
      usuarioId,
      usuarioNombre,
    };

    tx.set(contadorVentaRef, { ultimo: siguienteVenta }, { merge: true });
    tx.set(contadorMovRef, { ultimo: siguienteMov }, { merge: true });
    tx.set(ventaRef, { ...venta, fecha: firebase.firestore.FieldValue.serverTimestamp() });
    resultado = { id: ventaRef.id, ...venta, fecha: null };
  });

  return resultado;
}

/** Ticket de 80 mm en PDF (descarga directa). */
async function generarTicketPDF({ venta, empresaNombre, logoDataUrl, nombreDeposito }) {
  const { jsPDF } = window.jspdf;
  const W = 80;
  const margen = 4;
  const anchoUtil = W - margen * 2;
  const alto = 70 + venta.items.length * 10 + (venta.pagos || []).length * 5;
  const doc = new jsPDF({ unit: "mm", format: [W, alto] });
  let y = 6;

  if (logoDataUrl) {
    const dims = await obtenerDimensionesImagen(logoDataUrl);
    if (dims && dims.w > 0) {
      const ancho = 26;
      const h = ancho * (dims.h / dims.w);
      const fmt = /^data:image\/jpe?g/i.test(logoDataUrl) ? "JPEG" : "PNG";
      doc.addImage(logoDataUrl, fmt, (W - ancho) / 2, y, ancho, h);
      y += h + 3;
    }
  }

  doc.setFontSize(11);
  doc.setFont(undefined, "bold");
  doc.text(empresaNombre || "Ticket de venta", W / 2, y, { align: "center" });
  y += 5;
  doc.setFont(undefined, "normal");
  doc.setFontSize(8);
  doc.text(`Ticket ${venta.codigoVenta} (sin validez fiscal)`, W / 2, y, { align: "center" });
  y += 4;
  const fecha = venta.fecha && venta.fecha.toDate ? venta.fecha.toDate() : (venta.fechaLocal || new Date());
  doc.text(fecha.toLocaleString("es-PY"), W / 2, y, { align: "center" });
  y += 5;
  doc.text(`Cliente: ${venta.clienteNombre || "Consumidor final"}`, margen, y); y += 4;
  if (venta.clienteDocumento) { doc.text(`RUC/CI: ${venta.clienteDocumento}`, margen, y); y += 4; }
  if (nombreDeposito) { doc.text(`Depósito: ${nombreDeposito}`, margen, y); y += 4; }
  doc.text(`Atendió: ${venta.usuarioNombre || "—"}`, margen, y); y += 3;
  doc.line(margen, y, W - margen, y); y += 4;

  venta.items.forEach((it) => {
    const lineas = doc.splitTextToSize(it.nombreProducto, anchoUtil);
    doc.text(lineas, margen, y);
    y += lineas.length * 3.6;
    doc.text(`${it.cantidad} x ${Number(it.precioUnitario).toLocaleString("es-PY")}`, margen, y);
    doc.text(Number(it.subtotal).toLocaleString("es-PY"), W - margen, y, { align: "right" });
    y += 5;
  });

  doc.line(margen, y - 1, W - margen, y - 1); y += 3;
  if (venta.descuento > 0) {
    doc.text("Subtotal", margen, y); doc.text(Number(venta.subtotal).toLocaleString("es-PY"), W - margen, y, { align: "right" }); y += 4;
    doc.text("Descuento", margen, y); doc.text("-" + Number(venta.descuento).toLocaleString("es-PY"), W - margen, y, { align: "right" }); y += 4;
  }
  doc.setFont(undefined, "bold");
  doc.setFontSize(10);
  doc.text("TOTAL Gs.", margen, y);
  doc.text(Number(venta.total).toLocaleString("es-PY"), W - margen, y, { align: "right" });
  y += 5;
  {
    const liq = venta.liquidacionIva || calcularLiquidacionIva(venta.items, venta.descuento);
    doc.setFont(undefined, "normal");
    doc.setFontSize(7.5);
    const partes = [];
    if (liq.exenta > 0) partes.push(`Exentas: ${liq.exenta.toLocaleString("es-PY")}`);
    if (liq.iva5 > 0 || liq.gravada5 > 0) partes.push(`IVA 5%: ${liq.iva5.toLocaleString("es-PY")}`);
    if (liq.iva10 > 0 || liq.gravada10 > 0) partes.push(`IVA 10%: ${liq.iva10.toLocaleString("es-PY")}`);
    if (liq.sinIva > 0) partes.push(`Precio sin IVA (revendedor): ${liq.sinIva.toLocaleString("es-PY")}`);
    if (partes.length) { doc.text(partes.join("  ·  "), margen, y); y += 4; }
    y += 1;
  }
  doc.setFont(undefined, "normal");
  doc.setFontSize(8);
  (venta.pagos || []).forEach((p) => {
    doc.text(METODOS_PAGO[p.metodo] || p.metodo, margen, y);
    doc.text(Number(p.monto).toLocaleString("es-PY"), W - margen, y, { align: "right" });
    y += 4;
  });
  if (venta.saldoPendiente > 0) {
    doc.text(`Saldo a cobrar: Gs. ${Number(venta.saldoPendiente).toLocaleString("es-PY")}`, margen, y + 1);
    y += 5;
  }
  doc.setFontSize(8);
  doc.text("¡Gracias por su compra!", W / 2, y + 4, { align: "center" });
  doc.save(`ticket-${venta.codigoVenta}.pdf`);
}

/* ------------------------------------------------------------------ */
/* Comprobante de venta A4 (documento interno, sin validez fiscal)      */
/* Orden de campos inspirado en el KuDE: encabezado de empresa,         */
/* datos del cliente, detalle, totales y pie. Cuando se active SIFEN    */
/* este documento se reemplaza por la factura electrónica.              */
/* ------------------------------------------------------------------ */

const _UN = ["", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const _DEC = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const _CEN = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];

function _menorMil(n) {
  if (n === 100) return "cien";
  const c = Math.floor(n / 100);
  const r = n % 100;
  let s = _CEN[c];
  if (r > 0) {
    if (s) s += " ";
    if (r < 30) s += _UN[r];
    else s += _DEC[Math.floor(r / 10)] + (r % 10 ? " y " + _UN[r % 10] : "");
  }
  return s;
}
const _apocope = (t) => t.replace(/veintiuno$/, "veintiún").replace(/uno$/, "un");

/** 1234567 -> "un millón doscientos treinta y cuatro mil quinientos sesenta y siete" */
function numeroALetras(valor) {
  const n = Math.floor(Math.abs(Number(valor) || 0));
  if (n === 0) return "cero";
  const mill = Math.floor(n / 1000000);
  const mil = Math.floor((n % 1000000) / 1000);
  const resto = n % 1000;
  const partes = [];
  if (mill) partes.push(mill === 1 ? "un millón" : _apocope(numeroALetras(mill)) + " millones");
  if (mil) partes.push(mil === 1 ? "mil" : _apocope(_menorMil(mil)) + " mil");
  if (resto) partes.push(_menorMil(resto));
  return partes.join(" ");
}

async function generarComprobanteA4PDF({ venta, nombreDeposito }) {
  // Datos de la empresa, sucursal predeterminada y cliente (se leen al momento de imprimir).
  let empresa = {};
  let sucursal = {};
  let cliente = {};
  try {
    const cfg = await db.collection("configuracion").doc("general").get();
    if (cfg.exists) empresa = cfg.data();
  } catch (e) { console.warn(e); }
  try {
    const sn = await db.collection("sucursales").get();
    const lista = sn.docs.map((d) => d.data()).filter((s) => s.activo !== false);
    sucursal = lista.find((s) => s.predeterminada) || lista[0] || {};
  } catch (e) { console.warn(e); }
  if (venta.clienteId) {
    try {
      const cd = await db.collection("clientes").doc(venta.clienteId).get();
      if (cd.exists) cliente = cd.data();
    } catch (e) { console.warn(e); }
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const L = 10;          // margen izquierdo
  const R = 200;         // borde derecho
  const ANCHO = R - L;
  const PIE_Y = 287;     // límite inferior del contenido
  const nf = (v) => Number(v || 0).toLocaleString("es-PY");
  const logoDataUrl = empresa.logoDataUrl || "";
  // Ancho de la etiqueta en negrita (se mide en la misma fuente en que se dibuja).
  const wEtq = (etq) => { doc.setFont(undefined, "bold"); return doc.getTextWidth(etq) + 2; };

  doc.setLineWidth(0.3);
  doc.setDrawColor(0);

  // --- Franja superior
  doc.rect(L, 10, ANCHO, 6);
  doc.setFont(undefined, "bold");
  doc.setFontSize(8.5);
  doc.text("COMPROBANTE DE VENTA — DOCUMENTO INTERNO SIN VALIDEZ FISCAL", (L + R) / 2, 14.2, { align: "center" });

  // --- Bloque empresa (izq) y número (der)
  const yEmp = 16;
  const altoEmp = 42;
  const xDiv = 135;
  doc.rect(L, yEmp, ANCHO, altoEmp);
  doc.line(xDiv, yEmp, xDiv, yEmp + altoEmp);

  let y = yEmp + 4;
  if (logoDataUrl) {
    const dims = await obtenerDimensionesImagen(logoDataUrl);
    if (dims && dims.w > 0) {
      let w = 38;
      let h = w * (dims.h / dims.w);
      if (h > 18) { h = 18; w = h * (dims.w / dims.h); }
      const fmt = /^data:image\/jpe?g/i.test(logoDataUrl) ? "JPEG" : "PNG";
      doc.addImage(logoDataUrl, fmt, L + 3, y, w, h);
      y += h + 3;
    }
  }
  doc.setFont(undefined, "bold");
  doc.setFontSize(10);
  doc.text(empresa.empresaNombre || "", L + 3, y + 1);
  y += 5;
  doc.setFontSize(8);
  const lineaEmpresa = (etq, val) => {
    if (!val) return;
    const t = doc.splitTextToSize(val, xDiv - L - 8 - wEtq(etq));
    doc.setFont(undefined, "bold"); doc.text(etq, L + 3, y);
    doc.setFont(undefined, "normal"); doc.text(t, L + 3 + wEtq(etq), y);
    y += 3.6 * t.length;
  };
  lineaEmpresa("Dirección:", sucursal.direccion || empresa.empresaDireccion);
  lineaEmpresa("Ciudad:", empresa.empresaCiudad);
  lineaEmpresa("Teléfono:", empresa.empresaTelefono);
  lineaEmpresa("Correo Electrónico:", empresa.empresaEmail);

  // Derecha: RUC, tipo de documento y número
  let yd = yEmp + 6;
  doc.setFontSize(8.5);
  if (empresa.empresaRuc) {
    doc.setFont(undefined, "bold"); doc.text("RUC:", xDiv + 4, yd);
    doc.setFont(undefined, "normal"); doc.text(String(empresa.empresaRuc), xDiv + 14, yd);
  }
  doc.setFont(undefined, "bold");
  doc.setFontSize(12);
  doc.text("COMPROBANTE", xDiv + 4, yEmp + 24);
  doc.text("DE VENTA", xDiv + 4, yEmp + 30);
  doc.text(venta.codigoVenta, xDiv + 4, yEmp + 37);

  // --- Bloque cliente (izq) y condiciones (der)
  const yCli = yEmp + altoEmp + 1.5;
  const altoCli = 27;
  doc.rect(L, yCli, ANCHO, altoCli);
  doc.line(xDiv, yCli, xDiv, yCli + altoCli);
  doc.setFontSize(8);
  let yc = yCli + 5;
  const lineaCli = (etq, val) => {
    if (!val) return;
    const t = doc.splitTextToSize(String(val), xDiv - L - 8 - wEtq(etq));
    doc.setFont(undefined, "bold"); doc.text(etq, L + 3, yc);
    doc.setFont(undefined, "normal"); doc.text(t[0], L + 3 + wEtq(etq), yc);
    yc += 4;
  };
  lineaCli("RUC / C.I.:", venta.clienteDocumento || cliente.ruc || "Sin identificar");
  lineaCli("Nombre o Razón Social:", venta.clienteNombre || "Consumidor final");
  lineaCli("Dirección:", cliente.direccion);
  lineaCli("Teléfono:", cliente.telefono);
  lineaCli("Correo Electrónico:", cliente.email);

  const fecha = venta.fecha && venta.fecha.toDate ? venta.fecha.toDate() : (venta.fechaLocal || new Date());
  let yr = yCli + 5;
  const lineaDer = (etq, val) => {
    doc.setFont(undefined, "bold"); doc.text(etq, xDiv + 4, yr);
    doc.setFont(undefined, "normal"); doc.text(String(val), xDiv + 4 + wEtq(etq), yr);
    yr += 4;
  };
  const p2 = (x) => String(x).padStart(2, "0");
  lineaDer("Fecha de Emisión:", `${p2(fecha.getDate())}/${p2(fecha.getMonth() + 1)}/${fecha.getFullYear()} ${p2(fecha.getHours())}:${p2(fecha.getMinutes())}:${p2(fecha.getSeconds())}`);
  lineaDer("Condición de Venta:", venta.condicion === "credito" ? "Crédito" : "Contado");
  lineaDer("Moneda:", "Guaraníes (PYG)");
  if (nombreDeposito) lineaDer("Depósito:", nombreDeposito);

  // --- Detalle
  const hayRevendedor = (venta.items || []).some((it) => it.sinIva);
  const columnas = [
    [
      { content: "Código", rowSpan: 2 },
      { content: "Descripción", rowSpan: 2 },
      { content: "Unidad de medida", rowSpan: 2 },
      { content: "Cantidad", rowSpan: 2 },
      { content: "Precio Unitario", rowSpan: 2 },
      { content: "Valor de Venta", colSpan: hayRevendedor ? 4 : 3 },
    ],
    hayRevendedor ? ["Exentas", "5%", "10%", "Sin IVA"] : ["Exentas", "5%", "10%"],
  ];
  const tasaDe = (it) => (it.ivaTasa === 0 || it.ivaTasa === 5 ? it.ivaTasa : 10);
  const colsTasa = { 0: 0, 5: 0, 10: 0, sin: 0 };
  const filas = (venta.items || []).map((it) => {
    const t = tasaDe(it);
    if (it.sinIva) colsTasa.sin += it.subtotal || 0; else colsTasa[t] += it.subtotal || 0;
    return [
      it.codigoInterno || "",
      it.nombreProducto || "",
      "UNI",
      nf(it.cantidad),
      nf(it.precioUnitario),
      !it.sinIva && t === 0 ? nf(it.subtotal) : "0",
      !it.sinIva && t === 5 ? nf(it.subtotal) : "0",
      !it.sinIva && t === 10 ? nf(it.subtotal) : "0",
      ...(hayRevendedor ? [it.sinIva ? nf(it.subtotal) : "0"] : []),
    ];
  });
  const liq = venta.liquidacionIva || calcularLiquidacionIva(venta.items || [], venta.descuento);
  const altoTotales = 52;
  doc.autoTable({
    startY: yCli + altoCli + 1.5,
    head: columnas,
    body: filas,
    theme: "grid",
    margin: { left: L, right: 210 - R, bottom: 297 - PIE_Y + altoTotales + 2 },
    styles: { fontSize: 7.5, cellPadding: 1.5, lineColor: [0, 0, 0], lineWidth: 0.2, textColor: 0, valign: "middle" },
    headStyles: { fillColor: [235, 235, 235], textColor: 0, halign: "center", fontStyle: "bold" },
    columnStyles: {
      0: { cellWidth: 19 },
      2: { cellWidth: 14, halign: "center" },
      3: { cellWidth: 14, halign: "right" },
      4: { cellWidth: 21, halign: "right" },
      5: { cellWidth: 21, halign: "right" },
      6: { cellWidth: 21, halign: "right" },
      7: { cellWidth: 21, halign: "right" },
      ...(hayRevendedor ? { 8: { cellWidth: 21, halign: "right" } } : {}),
    },
  });

  // --- Totales (siempre al pie de la última página)
  let yT = PIE_Y - altoTotales;
  if (doc.lastAutoTable.finalY + 3 > yT) {
    doc.addPage();
    yT = PIE_Y - altoTotales;
  }
  doc.rect(L, yT, ANCHO, altoTotales);
  const xTot = 105;
  doc.line(xTot, yT, xTot, yT + altoTotales - 9);

  // Izquierda: forma de pago
  doc.setFontSize(8);
  let yp = yT + 5;
  doc.setFont(undefined, "bold");
  doc.text("FORMA DE PAGO", L + 3, yp);
  doc.setFont(undefined, "normal");
  yp += 4.5;
  (venta.pagos || []).forEach((p) => {
    doc.text(METODOS_PAGO[p.metodo] || p.metodo, L + 3, yp);
    doc.text(nf(p.monto), xTot - 4, yp, { align: "right" });
    yp += 4;
  });
  if (venta.saldoPendiente > 0) {
    doc.setFont(undefined, "bold");
    doc.text("SALDO A COBRAR", L + 3, yp + 1);
    doc.text(nf(venta.saldoPendiente), xTot - 4, yp + 1, { align: "right" });
  }

  // Derecha: subtotal / descuento / total / en letras
  const fila = (etq, val, yy, negrita) => {
    doc.setFont(undefined, negrita ? "bold" : "normal");
    doc.text(etq, xTot + 3, yy);
    doc.text(val, R - 3, yy, { align: "right" });
  };
  fila("SUBTOTAL:", nf(venta.subtotal != null ? venta.subtotal : venta.total), yT + 6, true);
  fila("DESCUENTO:", nf(venta.descuento || 0), yT + 12, true);
  doc.line(xTot, yT + 15, R, yT + 15);
  doc.setFontSize(10);
  fila("TOTAL DE LA OPERACIÓN:", nf(venta.total), yT + 21, true);
  doc.setFontSize(8);
  doc.line(xTot, yT + 24, R, yT + 24);
  doc.setFont(undefined, "bold");
  doc.text("TOTAL EN LETRAS:", xTot + 3, yT + 29);
  doc.setFont(undefined, "normal");
  const letras = "Guaraníes " + numeroALetras(venta.total) + ".";
  doc.text(doc.splitTextToSize(letras.charAt(0).toUpperCase() + letras.slice(1), R - xTot - 6), xTot + 3, yT + 33);

  // Liquidación del IVA (franja inferior del cuadro de totales)
  const yIva = yT + altoTotales - 9;
  doc.line(L, yIva, R, yIva);
  doc.setFont(undefined, "bold");
  doc.text("SUBTOTAL (valor de venta):", L + 3, yIva + 4);
  doc.setFont(undefined, "normal");
  doc.text(`Exentas ${nf(colsTasa[0])}   ·   5% ${nf(colsTasa[5])}   ·   10% ${nf(colsTasa[10])}` + (hayRevendedor ? `   ·   Sin IVA ${nf(colsTasa.sin)}` : ""), L + 50, yIva + 4);
  doc.setFont(undefined, "bold");
  doc.text("LIQUIDACIÓN DEL IVA:", L + 3, yIva + 7.8);
  doc.setFont(undefined, "normal");
  doc.text(`(5%) ${nf(liq.iva5)}   ·   (10%) ${nf(liq.iva10)}`, L + 50, yIva + 7.8);
  doc.setFont(undefined, "bold");
  doc.text(`TOTAL IVA: ${nf(liq.totalIva)}`, R - 3, yIva + 7.8, { align: "right" });

  // --- Leyenda y pie en todas las páginas
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    if (venta.estado === "anulada") {
      doc.setTextColor(200, 40, 40);
      doc.setFont(undefined, "bold");
      doc.setFontSize(70);
      doc.text("ANULADO", 105, 160, { align: "center", angle: 35 });
      doc.setTextColor(0);
    }
    doc.setFontSize(7.5);
    doc.setFont(undefined, "normal");
    doc.text("Documento interno de control de ventas. No reemplaza a la factura; no tiene validez fiscal.", L, 291);
    doc.text(`Atendió: ${venta.usuarioNombre || "—"}`, L, 295);
    doc.text(`Página ${i} de ${total}`, R, 295, { align: "right" });
  }

  doc.save(`comprobante-${venta.codigoVenta}.pdf`);
}

function PosBuscador({ productos, depositoId, tipoCliente, onAgregar }) {
  const [q, setQ] = useState("");
  const texto = q.trim().toLowerCase();

  const coincide = (p) =>
    (p.nombre || "").toLowerCase().includes(texto) ||
    (p.codigoInterno || "").toLowerCase().includes(texto) ||
    (p.codigoBarraPrincipal || "").toLowerCase().includes(texto) ||
    (p.codigosBarraAdicionales || []).some((c) => String(c).toLowerCase().includes(texto));

  const resultados = texto
    ? productos.filter((p) => p.activo !== false && coincide(p)).slice(0, 8)
    : [];
  const stockEn = (p) => (p.stockPorDeposito || {})[depositoId] || 0;

  const agregar = (p) => { onAgregar(p); setQ(""); };

  const onKeyDown = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (!texto) return;
    // Código de barra / interno exacto (lector de código de barras): se agrega directo.
    const exacto = productos.find((p) =>
      p.activo !== false && (
        (p.codigoBarraPrincipal || "").toLowerCase() === texto ||
        (p.codigoInterno || "").toLowerCase() === texto ||
        (p.codigosBarraAdicionales || []).some((c) => String(c).toLowerCase() === texto)
      )
    );
    if (exacto) return agregar(exacto);
    if (resultados.length === 1) agregar(resultados[0]);
  };

  return (
    <div>
      <input
        autoFocus
        placeholder="Buscar por nombre, código o escanear código de barra..."
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={onKeyDown}
      />
      {texto ? (
        <div className="pos-resultados">
          {resultados.length === 0 ? (
            <div className="pos-resultado-vacio">Sin resultados.</div>
          ) : resultados.map((p) => {
            const st = stockEn(p);
            const { precio } = precioUnitarioPara(p, 1, tipoCliente);
            return (
              <button type="button" key={p.id} className="pos-resultado" disabled={st <= 0} onClick={() => agregar(p)}>
                <span>
                  <strong>{p.nombre}</strong>
                  <small>{p.codigoInterno}{p.codigoBarraPrincipal ? ` · ${p.codigoBarraPrincipal}` : ""}</small>
                </span>
                <span style={{ textAlign: "right" }}>
                  <strong>{precio != null ? formatoGs(precio) : "Sin precio"}</strong>
                  <small>Stock: {st}</small>
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function PuntoVentaPage({ currentUid, currentUserName, role, empresaNombre, logoDataUrl }) {
  const productos = useColeccionSimple("productos");
  const depositos = useColeccionSimple("depositos");
  const clientes = useColeccionSimple("clientes");
  const vendedores = useColeccionSimple("vendedores");
  const { params: paramsPrecios } = useParametrosPrecios();

  const [depositoId, setDepositoId] = useState("");
  const [clienteId, setClienteId] = useState("");
  const [vendedorId, setVendedorId] = useState("");
  const [carrito, setCarrito] = useState([]); // [{productoId, cantidad}]
  const [descuento, setDescuento] = useState("");
  const [pagos, setPagos] = useState([{ metodo: "efectivo", monto: "" }]);
  const [recibido, setRecibido] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [ultimaVenta, setUltimaVenta] = useState(null);

  const puedeDescuento = hasActionAccess(role, "pos.descuento");
  const depositosActivos = depositos.filter((d) => d.activo !== false);

  useEffect(() => {
    if (!depositoId && depositosActivos.length > 0) setDepositoId(depositosActivos[0].id);
  }, [depositosActivos.length]);

  const prod = (id) => productos.find((p) => p.id === id);
  const stockEn = (p) => (p ? (p.stockPorDeposito || {})[depositoId] || 0 : 0);

  const clienteSel = clientes.find((c) => c.id === clienteId);
  const tipoCliente = clienteSel && TIPOS_CLIENTE[clienteSel.tipoCliente] ? clienteSel.tipoCliente : "final";

  const lineas = carrito.map((it) => {
    const p = prod(it.productoId);
    const cant = Number(it.cantidad) || 0;
    const { precio, tipoPrecio } = p ? precioUnitarioPara(p, cant, tipoCliente) : { precio: null, tipoPrecio: null };
    return { ...it, p, cant, precio, tipoPrecio, sub: (precio || 0) * cant };
  });
  const subtotal = lineas.reduce((a, l) => a + l.sub, 0);
  const unidadesVenta = lineas.reduce((a, l) => a + l.cant, 0);
  const minimoTipo = tipoCliente !== "final" ? paramsPrecios.cantidadMinima[tipoCliente] : 0;
  const avisoCantidad = minimoTipo > 0 && unidadesVenta > 0 && unidadesVenta < minimoTipo
    ? `${TIPOS_CLIENTE[tipoCliente]}: la cantidad mínima habitual es ${minimoTipo} y esta venta lleva ${unidadesVenta}. Se aplica igual su precio.`
    : "";
  const desc = Math.min(Math.max(Math.round(Number(descuento) || 0), 0), subtotal);
  const total = subtotal - desc;

  // Con un único pago sin monto, se asume que paga el total.
  const pagosEfectivos = pagos.length === 1 && pagos[0].monto === ""
    ? [{ ...pagos[0], monto: total }]
    : pagos.map((x) => ({ ...x, monto: Number(x.monto) || 0 }));
  const sumaPagos = pagosEfectivos.reduce((a, x) => a + (Number(x.monto) || 0), 0);
  const restante = total - sumaPagos;
  const soloEfectivo = pagosEfectivos.length === 1 && pagosEfectivos[0].metodo === "efectivo";
  const vuelto = soloEfectivo && recibido !== "" ? Number(recibido) - total : null;

  const agregarProducto = (p) => {
    setError("");
    setCarrito((arr) => {
      const i = arr.findIndex((x) => x.productoId === p.id);
      if (i >= 0) return arr.map((x, idx) => (idx === i ? { ...x, cantidad: Number(x.cantidad) + 1 } : x));
      return [...arr, { productoId: p.id, cantidad: 1 }];
    });
  };
  const cambiarCantidad = (i, v) => setCarrito((arr) => arr.map((x, idx) => (idx === i ? { ...x, cantidad: v } : x)));
  const quitar = (i) => setCarrito((arr) => arr.filter((_, idx) => idx !== i));
  const cambiarPago = (i, campo, v) => setPagos((arr) => arr.map((x, idx) => (idx === i ? { ...x, [campo]: v } : x)));

  const nuevaVenta = () => {
    setCarrito([]); setDescuento(""); setPagos([{ metodo: "efectivo", monto: "" }]);
    setRecibido(""); setClienteId(""); setError(""); setUltimaVenta(null);
  };

  const confirmar = async () => {
    setError("");
    if (!depositoId) return setError("Elegí el depósito desde donde se vende.");
    if (carrito.length === 0) return setError("El carrito está vacío.");
    for (const l of lineas) {
      if (!(l.cant > 0) || !Number.isInteger(l.cant)) return setError(`Cantidad inválida en "${l.p ? l.p.nombre : "producto"}".`);
      if (l.precio == null) return setError(`"${l.p.nombre}" no tiene precio cargado.`);
      if (l.cant > stockEn(l.p)) return setError(`Stock insuficiente de "${l.p.nombre}" (hay ${stockEn(l.p)}).`);
    }
    if (restante !== 0) return setError(`Los pagos no coinciden con el total (${restante > 0 ? "faltan" : "sobran"} ${formatoGs(Math.abs(restante))}).`);
    if (pagosEfectivos.some((x) => x.metodo === "credito" && x.monto > 0) && !clienteId) {
      return setError("Para vender a crédito elegí un cliente.");
    }
    setSaving(true);
    try {
      const venta = await registrarVenta({
        depositoId,
        clienteId: clienteId || null,
        vendedorId: vendedorId || null,
        items: lineas.map((l) => ({ productoId: l.productoId, cantidad: l.cant })),
        descuento: desc,
        pagos: pagosEfectivos,
        usuarioId: currentUid,
        usuarioNombre: currentUserName,
      });
      setUltimaVenta({ ...venta, fechaLocal: new Date() });
    } catch (err) {
      console.error(err);
      setError(err.message || "No se pudo registrar la venta.");
    } finally {
      setSaving(false);
    }
  };

  const nombreDeposito = (id) => (depositos.find((d) => d.id === id) || {}).nombre || "";

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Punto de venta</h1>
          <p>Escaneá o buscá productos, cobrá y descontá stock del depósito. Comprobante: ticket interno.</p>
        </div>
      </div>

      {error ? <div className="form-error">{error}</div> : null}

      <div className="pos-grid">
        <div>
          <div className="card">
            <div className="card-body">
              <div className="form-grid-2" style={{ marginBottom: 12 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>Depósito (de dónde sale la mercadería)</label>
                  <select value={depositoId} onChange={(e) => { setDepositoId(e.target.value); setCarrito([]); }}>
                    {depositosActivos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>Cliente</label>
                  <select value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
                    <option value="">Consumidor final</option>
                    {clientes.filter((c) => c.activo !== false).map((c) => (
                      <option key={c.id} value={c.id}>{c.nombre}{c.ruc ? ` · ${c.ruc}` : ""}</option>
                    ))}
                  </select>
                </div>
                {vendedores.some((v) => v.activo !== false) ? (
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label>Vendedor (opcional)</label>
                    <select value={vendedorId} onChange={(e) => setVendedorId(e.target.value)}>
                      <option value="">Sin vendedor</option>
                      {vendedores.filter((v) => v.activo !== false).map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}
                    </select>
                  </div>
                ) : null}
              </div>
              {tipoCliente !== "final" ? (
                <div style={{ fontSize: 12.5, margin: "8px 0", color: "var(--color-accent)", fontWeight: 600 }}>
                  Precios de {TIPOS_CLIENTE[tipoCliente]} · sin IVA (no se les agrega IVA)
                </div>
              ) : null}
              {avisoCantidad ? (
                <div style={{ fontSize: 12.5, margin: "0 0 8px", padding: "6px 10px", background: "#fff4d6", border: "1px solid #e8d08a", borderRadius: "var(--radius)" }}>{avisoCantidad}</div>
              ) : null}
              <PosBuscador productos={productos} depositoId={depositoId} tipoCliente={tipoCliente} onAgregar={agregarProducto} />
            </div>
          </div>

          <div className="card">
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr><th>Producto</th><th style={{ width: 90 }}>Cant.</th><th>Precio</th><th>Subtotal</th><th></th></tr>
                </thead>
                <tbody>
                  {lineas.length === 0 ? (
                    <tr><td colSpan={5} style={{ color: "var(--color-text-soft)" }}>El carrito está vacío.</td></tr>
                  ) : lineas.map((l, i) => (
                    <tr key={l.productoId}>
                      <td>
                        {l.p ? l.p.nombre : "(producto eliminado)"}
                        <div style={{ fontSize: 11.5, color: "var(--color-text-soft)" }}>
                          Stock: {stockEn(l.p)}{l.tipoPrecio && l.tipoPrecio !== "final" ? ` · precio ${(TIPOS_CLIENTE[l.tipoPrecio] || "").toLowerCase()}, sin IVA` : ""}
                        </div>
                      </td>
                      <td>
                        <input type="number" min="1" step="1" value={l.cantidad}
                          onChange={(e) => cambiarCantidad(i, e.target.value)} style={{ width: 80 }} />
                      </td>
                      <td>{l.precio != null ? formatoGs(l.precio) : "Sin precio"}</td>
                      <td>{formatoGs(l.sub)}</td>
                      <td><button type="button" className="icon-btn" onClick={() => quitar(i)}>Quitar</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div>
          <div className="card">
            <div className="card-body">
              <div className="pos-fila"><span>Subtotal</span><strong>{formatoGs(subtotal)}</strong></div>
              {puedeDescuento ? (
                <div className="field" style={{ margin: "8px 0" }}>
                  <label>Descuento (Gs.)</label>
                  <input type="number" min="0" step="1" value={descuento} onChange={(e) => setDescuento(e.target.value)} />
                </div>
              ) : null}
              {tipoCliente !== "final" ? (
                <div style={{ fontSize: 12, color: "var(--color-text-soft)", textAlign: "right", margin: "0 0 4px" }}>
                  Precio sin IVA: el total no incluye IVA
                </div>
              ) : null}
              <div className="pos-total"><span>TOTAL</span><strong>{formatoGs(total)}</strong></div>

              <h4 style={{ margin: "16px 0 8px" }}>Pagos</h4>
              {pagos.map((x, i) => (
                <div key={i} style={{ display: "flex", gap: 6, marginBottom: 6 }}>
                  <select value={x.metodo} onChange={(e) => cambiarPago(i, "metodo", e.target.value)} style={{ flex: 1 }}>
                    {Object.entries(METODOS_PAGO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <input type="number" min="0" step="1" style={{ width: 120 }}
                    placeholder={pagos.length === 1 ? String(total) : "Monto"}
                    value={x.monto} onChange={(e) => cambiarPago(i, "monto", e.target.value)} />
                  {pagos.length > 1 ? (
                    <button type="button" className="icon-btn" onClick={() => setPagos((arr) => arr.filter((_, idx) => idx !== i))}>×</button>
                  ) : null}
                </div>
              ))}
              <button type="button" className="btn btn-secondary" style={{ width: "auto" }}
                onClick={() => setPagos((arr) => [...(arr.length === 1 && arr[0].monto === "" ? [{ ...arr[0], monto: String(total) }] : arr), { metodo: "efectivo", monto: "" }])}>
                + Dividir pago
              </button>
              {pagos.length > 1 ? (
                <p style={{ fontSize: 12.5, margin: "8px 0 0", color: restante === 0 ? "var(--color-success)" : "var(--color-danger)" }}>
                  {restante === 0 ? "Pagos completos." : restante > 0 ? `Falta cobrar ${formatoGs(restante)}` : `Sobran ${formatoGs(-restante)}`}
                </p>
              ) : null}

              {soloEfectivo ? (
                <div className="field" style={{ marginTop: 12 }}>
                  <label>Efectivo recibido (opcional, para calcular vuelto)</label>
                  <input type="number" min="0" step="1" value={recibido} onChange={(e) => setRecibido(e.target.value)} />
                  {vuelto != null ? (
                    <p style={{ margin: "6px 0 0", fontWeight: 600, color: vuelto >= 0 ? "inherit" : "var(--color-danger)" }}>
                      {vuelto >= 0 ? `Vuelto: ${formatoGs(vuelto)}` : `Faltan ${formatoGs(-vuelto)}`}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <button type="button" className="btn btn-primary" style={{ marginTop: 16 }} disabled={saving || carrito.length === 0} onClick={confirmar}>
                {saving ? "Registrando..." : `Cobrar ${formatoGs(total)}`}
              </button>
              <button type="button" className="btn btn-secondary" style={{ marginTop: 8 }} onClick={nuevaVenta}>Vaciar / nueva venta</button>
            </div>
          </div>
        </div>
      </div>

      {ultimaVenta ? (
        <div className="modal-backdrop">
          <div className="modal">
            <div className="modal-header"><h3>Venta registrada</h3></div>
            <div className="modal-body">
              <p style={{ marginTop: 0 }}>
                <strong>{ultimaVenta.codigoVenta}</strong> · {formatoGs(ultimaVenta.total)}
                {ultimaVenta.condicion === "credito" ? " · queda saldo a cobrar" : ""}
              </p>
              {vuelto != null && vuelto >= 0 && soloEfectivo ? <p>Vuelto: <strong>{formatoGs(vuelto)}</strong></p> : null}
              <p style={{ fontSize: 12.5, color: "var(--color-text-soft)" }}>El stock ya se descontó.</p>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" style={{ width: "auto" }}
                onClick={() => generarTicketPDF({ venta: ultimaVenta, empresaNombre, logoDataUrl, nombreDeposito: nombreDeposito(ultimaVenta.depositoId) })}>
                Ticket 80 mm
              </button>
              <button type="button" className="btn btn-secondary" style={{ width: "auto" }}
                onClick={() => generarComprobanteA4PDF({ venta: ultimaVenta, nombreDeposito: nombreDeposito(ultimaVenta.depositoId) })}>
                Comprobante A4
              </button>
              <button type="button" className="btn btn-primary" style={{ width: "auto" }} onClick={nuevaVenta}>Nueva venta</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Anula una venta: devuelve el stock al depósito, descuenta el crédito del cliente y la marca "anulada". */
async function anularVenta({ ventaId, motivo, usuarioId, usuarioNombre }) {
  const ventaRef = db.collection("ventas").doc(ventaId);
  const contadorMovRef = db.collection("contadores").doc("movimientosStock");

  await db.runTransaction(async (tx) => {
    const ventaDoc = await tx.get(ventaRef);
    if (!ventaDoc.exists) throw new Error("La venta ya no existe.");
    const v = ventaDoc.data();
    if (v.estado !== "emitida") throw new Error("Esta venta ya está anulada.");
    if ((v.totalDevuelto || 0) > 0) throw new Error("Esta venta tiene devoluciones registradas (notas de crédito) y no se puede anular.");

    const productoRefs = (v.items || []).map((it) => db.collection("productos").doc(it.productoId));
    const productoDocs = await Promise.all(productoRefs.map((ref) => tx.get(ref)));
    const clienteRef = v.clienteId && v.saldoPendiente > 0 ? db.collection("clientes").doc(v.clienteId) : null;
    const clienteDoc = clienteRef ? await tx.get(clienteRef) : null;
    const contadorMovDoc = await tx.get(contadorMovRef);

    let siguienteMov = contadorMovDoc.exists ? contadorMovDoc.data().ultimo || 0 : 0;

    (v.items || []).forEach((it, idx) => {
      const pd = productoDocs[idx];
      if (!pd.exists) return; // producto eliminado: no hay stock que reponer
      const stockPorDeposito = { ...(pd.data().stockPorDeposito || {}) };
      stockPorDeposito[v.depositoId] = (stockPorDeposito[v.depositoId] || 0) + it.cantidad;
      const stockTotal = Object.values(stockPorDeposito).reduce((a, b) => a + b, 0);
      tx.update(productoRefs[idx], {
        stockPorDeposito,
        stockTotal,
        actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
      });
      siguienteMov += 1;
      tx.set(db.collection("movimientosStock").doc(), {
        codigoMovimiento: "M-" + String(siguienteMov).padStart(6, "0"),
        tipo: "ingreso",
        productoId: it.productoId,
        depositoOrigenId: null,
        depositoDestinoId: v.depositoId,
        cantidad: it.cantidad,
        motivo: `Anulación de venta ${v.codigoVenta}`,
        ventaId,
        codigoVenta: v.codigoVenta,
        usuarioId,
        usuarioNombre,
        fecha: firebase.firestore.FieldValue.serverTimestamp(),
      });
    });

    if (clienteRef && clienteDoc.exists) {
      tx.update(clienteRef, {
        saldoPendiente: Math.max((clienteDoc.data().saldoPendiente || 0) - v.saldoPendiente, 0),
        actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
      });
    }

    tx.set(contadorMovRef, { ultimo: siguienteMov }, { merge: true });
    const creditoOriginal = (v.pagos || []).filter((p) => p.metodo === "credito").reduce((a, p) => a + p.monto, 0);
    const cobradoAlAnular = Math.max(creditoOriginal - (v.saldoPendiente || 0), 0);
    tx.update(ventaRef, {
      estado: "anulada",
      saldoPendiente: 0,
      cobradoAlAnular,
      motivoAnulacion: motivo,
      anuladaPorId: usuarioId,
      anuladaPorNombre: usuarioNombre,
      anuladaEn: firebase.firestore.FieldValue.serverTimestamp(),
    });
  });
}

function VentasPage({ empresaNombre, logoDataUrl, role, currentUid, currentUserName }) {
  const [ventas, setVentas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState("");
  const [verDetalle, setVerDetalle] = useState(null);
  const [anulando, setAnulando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [errorAnular, setErrorAnular] = useState("");
  const [savingAnular, setSavingAnular] = useState(false);
  const [toast, setToast] = useState("");
  const depositos = useColeccionSimple("depositos");

  useEffect(() => {
    const unsub = db.collection("ventas").orderBy("fecha", "desc").limit(200).onSnapshot(
      (snap) => { setVentas(snap.docs.map((d) => ({ id: d.id, ...d.data() }))); setLoading(false); },
      (err) => { console.error(err); setLoading(false); }
    );
    return () => unsub();
  }, []);

  const nombreDeposito = (id) => (depositos.find((d) => d.id === id) || {}).nombre || "—";
  const visibles = !filtro ? ventas
    : filtro === "anulada" ? ventas.filter((v) => v.estado === "anulada")
    : ventas.filter((v) => v.condicion === filtro && v.estado !== "anulada");
  const totalVisible = visibles.reduce((a, v) => a + (v.estado === "anulada" ? 0 : (v.total || 0)), 0);

  const cerrarDetalle = () => { setVerDetalle(null); setAnulando(false); setMotivo(""); setErrorAnular(""); };

  const confirmarAnulacion = async () => {
    setErrorAnular("");
    if (motivo.trim().length < 3) return setErrorAnular("Escribí el motivo de la anulación.");
    setSavingAnular(true);
    try {
      await anularVenta({ ventaId: verDetalle.id, motivo: motivo.trim(), usuarioId: currentUid, usuarioNombre: currentUserName });
      cerrarDetalle();
      setToast("Venta anulada. El stock volvió al depósito.");
      setTimeout(() => setToast(""), 3500);
    } catch (err) {
      console.error(err);
      setErrorAnular(err.message || "No se pudo anular la venta.");
    } finally {
      setSavingAnular(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Ventas</h1>
          <p>Historial de ventas emitidas (últimas 200). Cada venta es inmutable; una devolución se registrará como operación aparte.</p>
        </div>
      </div>
      <div className="card">
        <div className="card-body" style={{ paddingBottom: 0, display: "flex", gap: 16, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div className="field" style={{ maxWidth: 220 }}>
            <label>Condición</label>
            <select value={filtro} onChange={(e) => setFiltro(e.target.value)}>
              <option value="">Todas</option>
              <option value="contado">Contado</option>
              <option value="credito">Crédito</option>
              <option value="anulada">Anuladas</option>
            </select>
          </div>
          <p style={{ marginBottom: 16, fontWeight: 600 }}>{visibles.length} ventas · {formatoGs(totalVisible)}</p>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr><th>Venta</th><th>Fecha</th><th>Cliente</th><th>Total</th><th>Condición</th><th>Usuario</th><th></th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7}>Cargando...</td></tr>
              ) : visibles.length === 0 ? (
                <tr><td colSpan={7} style={{ color: "var(--color-text-soft)" }}>Todavía no hay ventas.</td></tr>
              ) : visibles.map((v) => (
                <tr key={v.id}>
                  <td>{v.codigoVenta}</td>
                  <td>{v.fecha && v.fecha.toDate ? v.fecha.toDate().toLocaleString("es-PY") : "—"}</td>
                  <td>{v.clienteNombre || "Consumidor final"}</td>
                  <td>{formatoGs(v.total)}</td>
                  <td>
                    {v.estado === "anulada" ? <span className="oc-estado oc-anulada">Anulada</span>
                      : v.condicion === "credito" ? `Crédito (saldo ${formatoGs(v.saldoPendiente)})` : "Contado"}
                  </td>
                  <td>{v.usuarioNombre || "—"}</td>
                  <td><button className="icon-btn" onClick={() => setVerDetalle(v)}>Ver</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {verDetalle ? (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) cerrarDetalle(); }}>
          <div className="modal">
            <div className="modal-header">
              <h3>{verDetalle.codigoVenta}{verDetalle.estado === "anulada" ? " · ANULADA" : ""}</h3>
              <button type="button" className="modal-close" onClick={cerrarDetalle}>×</button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 12.5, color: "var(--color-text-soft)", marginTop: 0 }}>
                {verDetalle.clienteNombre} · {nombreDeposito(verDetalle.depositoId)}
              </p>
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr><th>Producto</th><th>Cant.</th><th>Precio</th><th>Subtotal</th></tr></thead>
                  <tbody>
                    {(verDetalle.items || []).map((it, i) => (
                      <tr key={i}><td>{it.nombreProducto}</td><td>{it.cantidad}</td><td>{formatoGs(it.precioUnitario)}{it.sinIva ? <small style={{ color: "var(--color-text-soft)" }}> sin IVA</small> : null}</td><td>{formatoGs(it.subtotal)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {verDetalle.descuento > 0 ? <p style={{ textAlign: "right", margin: "8px 0 0" }}>Descuento: -{formatoGs(verDetalle.descuento)}</p> : null}
              {(() => {
                const liq = verDetalle.liquidacionIva || calcularLiquidacionIva(verDetalle.items || [], verDetalle.descuento);
                return (
                  <p style={{ textAlign: "right", fontSize: 12, color: "var(--color-text-soft)", margin: "4px 0 0" }}>
                    IVA 10%: {formatoGs(liq.iva10)} · IVA 5%: {formatoGs(liq.iva5)} · Exentas: {formatoGs(liq.exenta)}{liq.sinIva > 0 ? ` · Sin IVA (revendedor): ${formatoGs(liq.sinIva)}` : ""}
                  </p>
                );
              })()}
              <p style={{ textAlign: "right", fontWeight: 600 }}>Total: {formatoGs(verDetalle.total)}</p>
              <p style={{ fontSize: 12.5, margin: 0 }}>
                {(verDetalle.pagos || []).map((p) => `${METODOS_PAGO[p.metodo] || p.metodo}: ${formatoGs(p.monto)}`).join(" · ")}
              </p>
              {verDetalle.estado === "anulada" ? (
                <p style={{ fontSize: 12.5, color: "var(--color-danger)", marginBottom: 0 }}>
                  Anulada por {verDetalle.anuladaPorNombre || "—"}: {verDetalle.motivoAnulacion || "sin motivo"}
                </p>
              ) : null}
              {anulando ? (
                <div className="field" style={{ marginTop: 12 }}>
                  <label>Motivo de la anulación</label>
                  <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej: error de carga, devolución del cliente..." autoFocus />
                  <p style={{ fontSize: 11.5, color: "var(--color-text-soft)", margin: "6px 0 0" }}>
                    Devuelve el stock al depósito y descuenta el crédito del cliente. No se puede deshacer.
                  </p>
                  {(() => {
                    const cred = (verDetalle.pagos || []).filter((p) => p.metodo === "credito").reduce((a, p) => a + p.monto, 0);
                    const cobrado = cred - (verDetalle.saldoPendiente || 0);
                    return cobrado > 0 ? (
                      <p style={{ fontSize: 12, color: "var(--color-danger)", margin: "6px 0 0" }}>
                        Atención: ya se cobraron {formatoGs(cobrado)} de esta venta. Esa plata hay que devolverla al cliente aparte; queda registrada en la venta.
                      </p>
                    ) : null;
                  })()}
                  {errorAnular ? <div className="form-error" style={{ marginTop: 8 }}>{errorAnular}</div> : null}
                </div>
              ) : null}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" style={{ width: "auto" }}
                onClick={() => generarTicketPDF({ venta: verDetalle, empresaNombre, logoDataUrl, nombreDeposito: nombreDeposito(verDetalle.depositoId) })}>
                Ticket 80 mm
              </button>
              <button type="button" className="btn btn-primary" style={{ width: "auto" }}
                onClick={() => generarComprobanteA4PDF({ venta: verDetalle, nombreDeposito: nombreDeposito(verDetalle.depositoId) })}>
                Comprobante A4
              </button>
              {hasActionAccess(role, "pos.anular_venta") && verDetalle.estado === "emitida" ? (
                anulando ? (
                  <button type="button" className="btn btn-danger" style={{ width: "auto" }} disabled={savingAnular} onClick={confirmarAnulacion}>
                    {savingAnular ? "Anulando..." : "Confirmar anulación"}
                  </button>
                ) : (
                  <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={() => setAnulando(true)}>Anular venta</button>
                )
              ) : null}
              <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={cerrarDetalle}>Cerrar</button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Finanzas · Cuentas a cobrar                                          */
/* Cobro de ventas a crédito. Cada cobro es un registro inmutable       */
/* (CB-000001) que se imputa a las ventas pendientes del cliente,       */
/* de la más antigua a la más nueva, y genera un movimiento financiero. */
/* ------------------------------------------------------------------ */

const METODOS_COBRO = { efectivo: "Efectivo", transferencia: "Transferencia", tarjeta: "Tarjeta", cheque: "Cheque" };

/** Reparte un monto entre las ventas (ya ordenadas de más antigua a más nueva). */
function imputarCobro(ventasPendientes, monto) {
  let resto = Math.round(Number(monto) || 0);
  const imputaciones = [];
  for (const v of ventasPendientes) {
    if (resto <= 0) break;
    const aplicar = Math.min(resto, v.saldoPendiente || 0);
    if (aplicar > 0) {
      imputaciones.push({ ventaId: v.id, codigoVenta: v.codigoVenta, monto: aplicar });
      resto -= aplicar;
    }
  }
  return { imputaciones, sobrante: resto };
}

async function registrarCobro({ clienteId, monto, metodo, observaciones, imputaciones, usuarioId, usuarioNombre, cuentaBancariaId }) {
  const montoTotal = imputaciones.reduce((a, x) => a + x.monto, 0);
  if (!(montoTotal > 0)) throw new Error("El monto a cobrar debe ser mayor a 0.");

  const contadorRef = db.collection("contadores").doc("cobros");
  const clienteRef = db.collection("clientes").doc(clienteId);
  const cobroRef = db.collection("cobros").doc();
  const movRef = db.collection("movimientosFinancieros").doc();
  const ventaRefs = imputaciones.map((x) => db.collection("ventas").doc(x.ventaId));
  let resultado = null;

  await db.runTransaction(async (tx) => {
    const clienteDoc = await tx.get(clienteRef);
    const ventaDocs = await Promise.all(ventaRefs.map((r) => tx.get(r)));
    const contadorDoc = await tx.get(contadorRef);
    const ctxBanco = cuentaBancariaId ? await leerContextoBanco(tx, [cuentaBancariaId]) : null;

    if (!clienteDoc.exists) throw new Error("El cliente ya no existe.");
    ventaDocs.forEach((vd, i) => {
      if (!vd.exists) throw new Error("Una de las ventas ya no existe.");
      const v = vd.data();
      if (v.estado !== "emitida") throw new Error(`La venta ${v.codigoVenta} fue anulada. Cerrá y volvé a abrir el cobro.`);
      if ((v.saldoPendiente || 0) < imputaciones[i].monto) {
        throw new Error(`La venta ${v.codigoVenta} ya no tiene ese saldo (otro cobro se registró). Cerrá y volvé a abrir el cobro.`);
      }
    });

    const siguiente = (contadorDoc.exists ? contadorDoc.data().ultimo || 0 : 0) + 1;
    const codigoCobro = "CB-" + String(siguiente).padStart(6, "0");

    ventaDocs.forEach((vd, i) => {
      tx.update(ventaRefs[i], {
        saldoPendiente: (vd.data().saldoPendiente || 0) - imputaciones[i].monto,
        actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
      });
    });
    tx.update(clienteRef, {
      saldoPendiente: Math.max((clienteDoc.data().saldoPendiente || 0) - montoTotal, 0),
      actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
    });

    const cobro = {
      codigoCobro,
      clienteId,
      clienteNombre: clienteDoc.data().nombre,
      clienteDocumento: clienteDoc.data().ruc || null,
      monto: montoTotal,
      metodo,
      observaciones: observaciones || null,
      imputaciones,
      usuarioId,
      usuarioNombre,
    };
    if (ctxBanco) {
      const mb = escribirMovBanco(tx, ctxBanco, cuentaBancariaId, {
        tipo: "cobro", signo: 1, monto: montoTotal, concepto: `Cobro ${codigoCobro} · ${clienteDoc.data().nombre}`,
        origen: "cobro", origenId: cobroRef.id, usuarioId, usuarioNombre,
      });
      cobro.cuentaBancariaId = cuentaBancariaId;
      cobro.cuentaBancariaNombre = ctxBanco.cuentas[cuentaBancariaId].data.nombre;
      cobro.movimientoBancarioId = mb.id;
    }
    tx.set(contadorRef, { ultimo: siguiente }, { merge: true });
    tx.set(cobroRef, { ...cobro, fecha: firebase.firestore.FieldValue.serverTimestamp() });
    tx.set(movRef, {
      tipo: "ingreso",
      origen: "cobro",
      cobroId: cobroRef.id,
      codigoCobro,
      clienteId,
      concepto: `Cobro ${codigoCobro} · ${clienteDoc.data().nombre}`,
      monto: montoTotal,
      metodo,
      cuentaBancariaId: cuentaBancariaId || null,
      usuarioId,
      usuarioNombre,
      fecha: firebase.firestore.FieldValue.serverTimestamp(),
    });
    resultado = { id: cobroRef.id, ...cobro, fecha: null };
  });
  return resultado;
}

/** Recibo de cobro en A4 (documento interno, sin validez fiscal). */
async function generarReciboCobroPDF({ cobro, modo }) {
  const esPago = modo === "pago";
  let empresa = {};
  try {
    const cfg = await db.collection("configuracion").doc("general").get();
    if (cfg.exists) empresa = cfg.data();
  } catch (e) { console.warn(e); }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const L = 10, R = 200, ANCHO = R - L;
  const nf = (v) => Number(v || 0).toLocaleString("es-PY");
  const fecha = cobro.fecha && cobro.fecha.toDate ? cobro.fecha.toDate() : (cobro.fechaLocal || new Date());
  const p2 = (x) => String(x).padStart(2, "0");
  const fechaTxt = `${p2(fecha.getDate())}/${p2(fecha.getMonth() + 1)}/${fecha.getFullYear()} ${p2(fecha.getHours())}:${p2(fecha.getMinutes())}`;

  doc.setLineWidth(0.3);
  doc.rect(L, 10, ANCHO, 6);
  doc.setFont(undefined, "bold");
  doc.setFontSize(8.5);
  doc.text((esPago ? "COMPROBANTE DE PAGO" : "RECIBO DE COBRO") + " — DOCUMENTO INTERNO SIN VALIDEZ FISCAL", (L + R) / 2, 14.2, { align: "center" });

  doc.rect(L, 16, ANCHO, 34);
  doc.line(135, 16, 135, 50);
  let y = 22;
  if (empresa.logoDataUrl) {
    const dims = await obtenerDimensionesImagen(empresa.logoDataUrl);
    if (dims && dims.w > 0) {
      let w = 34; let h = w * (dims.h / dims.w);
      if (h > 14) { h = 14; w = h * (dims.w / dims.h); }
      doc.addImage(empresa.logoDataUrl, /^data:image\/jpe?g/i.test(empresa.logoDataUrl) ? "JPEG" : "PNG", L + 3, 19, w, h);
      y = 19 + h + 4;
    }
  }
  doc.setFontSize(10);
  doc.text(empresa.empresaNombre || "", L + 3, y);
  doc.setFont(undefined, "normal");
  doc.setFontSize(8);
  [empresa.empresaRuc ? `RUC: ${empresa.empresaRuc}` : "", empresa.empresaTelefono || "", empresa.empresaEmail || ""]
    .filter(Boolean).forEach((t, i) => doc.text(t, L + 3, y + 4 + i * 3.6));
  doc.setFont(undefined, "bold");
  doc.setFontSize(12);
  doc.text(esPago ? "COMPROBANTE DE PAGO" : "RECIBO DE COBRO", 139, 28);
  doc.text(cobro.codigoCobro, 139, 35);
  doc.setFontSize(8.5);
  doc.setFont(undefined, "normal");
  doc.text(fechaTxt, 139, 42);

  doc.rect(L, 52, ANCHO, 30);
  doc.setFontSize(9);
  const fila = (etq, val, yy) => {
    doc.setFont(undefined, "bold"); doc.text(etq, L + 3, yy);
    doc.setFont(undefined, "normal"); doc.text(String(val), L + 3 + 34, yy);
  };
  fila(esPago ? "Pagamos a:" : "Recibimos de:", cobro.clienteNombre || "—", 59);
  fila("RUC / C.I.:", cobro.clienteDocumento || "—", 65);
  fila("Forma de pago:", METODOS_COBRO[cobro.metodo] || cobro.metodo, 71);
  doc.setFont(undefined, "bold"); doc.text("La suma de:", L + 3, 77);
  doc.setFont(undefined, "normal");
  const letras = "Guaraníes " + numeroALetras(cobro.monto) + ".";
  doc.text(doc.splitTextToSize(letras.charAt(0).toUpperCase() + letras.slice(1), ANCHO - 44)[0], L + 3 + 34, 77);

  doc.autoTable({
    startY: 85,
    head: [[esPago ? "Compra / Factura" : "Venta", "Monto imputado"]],
    body: (cobro.imputaciones || []).map((x) => [x.codigoVenta, nf(x.monto)]),
    foot: [[esPago ? "TOTAL PAGADO (Gs.)" : "TOTAL COBRADO (Gs.)", nf(cobro.monto)]],
    theme: "grid",
    margin: { left: L, right: 210 - R },
    styles: { fontSize: 9, cellPadding: 1.8, lineColor: [0, 0, 0], lineWidth: 0.2, textColor: 0 },
    headStyles: { fillColor: [235, 235, 235], textColor: 0, fontStyle: "bold" },
    footStyles: { fillColor: [245, 245, 245], textColor: 0, fontStyle: "bold" },
    columnStyles: { 1: { halign: "right" } },
  });
  let yf = doc.lastAutoTable.finalY + 6;
  if (cobro.observaciones) {
    doc.setFontSize(8.5);
    doc.text(doc.splitTextToSize(`Observaciones: ${cobro.observaciones}`, ANCHO), L, yf);
    yf += 8;
  }
  yf = Math.max(yf + 22, 130);
  doc.line(L + 10, yf, L + 75, yf);
  doc.line(R - 75, yf, R - 10, yf);
  doc.setFontSize(8.5);
  doc.text(esPago ? "Firma y aclaración del proveedor" : "Firma y aclaración del cliente", L + 42.5, yf + 4, { align: "center" });
  doc.text(`${esPago ? "Pagó" : "Recibió"}: ${cobro.usuarioNombre || "—"}`, R - 42.5, yf + 4, { align: "center" });
  doc.setFontSize(7.5);
  doc.text(esPago ? "Documento interno de control de pagos. No reemplaza a un recibo fiscal." : "Documento interno de control de cobranzas. No reemplaza a un recibo fiscal.", L, 291);
  if (cobro.estado === "anulado") {
    doc.setTextColor(215, 215, 215);
    doc.setFont(undefined, "bold");
    doc.setFontSize(80);
    doc.text("ANULADO", 105, 120, { align: "center", angle: 35 });
    doc.setTextColor(180, 30, 30);
    doc.setFontSize(9);
    doc.text(`DOCUMENTO ANULADO — ${cobro.motivoAnulacion || ""}`, L, 284);
    doc.setTextColor(0);
  }
  doc.save(`${esPago ? "comprobante-pago" : "recibo"}-${cobro.codigoCobro}.pdf`);
}

function CobroModal({ cliente, usuarioId, usuarioNombre, onClose, onListo }) {
  const [ventas, setVentas] = useState(null); // null = cargando
  const [monto, setMonto] = useState("");
  const [metodo, setMetodo] = useState("efectivo");
  const selBanco = useSeleccionCuentaBancaria(metodo);
  const [observaciones, setObservaciones] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    db.collection("ventas").where("clienteId", "==", cliente.id).where("condicion", "==", "credito").get()
      .then((snap) => {
        const lista = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
          .filter((v) => v.estado === "emitida" && (v.saldoPendiente || 0) > 0)
          .sort((a, b) => ((a.fecha && a.fecha.seconds) || 0) - ((b.fecha && b.fecha.seconds) || 0));
        setVentas(lista);
        setMonto(String(lista.reduce((a, v) => a + v.saldoPendiente, 0)));
      })
      .catch((err) => { console.error(err); setVentas([]); setError("No se pudieron leer las ventas del cliente."); });
  }, [cliente.id]);

  const totalPendiente = (ventas || []).reduce((a, v) => a + v.saldoPendiente, 0);
  const { imputaciones, sobrante } = imputarCobro(ventas || [], monto);
  const montoNum = Math.round(Number(monto) || 0);

  const confirmar = async () => {
    setError("");
    if (!(montoNum > 0)) return setError("Ingresá el monto a cobrar.");
    if (sobrante > 0) return setError(`El monto supera el saldo pendiente (${formatoGs(totalPendiente)}).`);
    setSaving(true);
    try {
      const cobro = await registrarCobro({
        clienteId: cliente.id, monto: montoNum, metodo, observaciones, imputaciones, usuarioId, usuarioNombre,
        cuentaBancariaId: metodo === "efectivo" ? null : (selBanco.cuentaId || null),
      });
      onListo({ ...cobro, fechaLocal: new Date() });
    } catch (err) {
      console.error(err);
      setError(err.message || "No se pudo registrar el cobro.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal">
        <div className="modal-header">
          <h3>Cobrar a {cliente.nombre}</h3>
          <button type="button" className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          {error ? <div className="form-error">{error}</div> : null}
          {ventas === null ? <p>Cargando...</p> : ventas.length === 0 ? (
            <p style={{ color: "var(--color-text-soft)" }}>Este cliente no tiene ventas a crédito pendientes.</p>
          ) : (
            <>
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr><th>Venta</th><th>Fecha</th><th>Saldo</th><th>Se cobra</th></tr></thead>
                  <tbody>
                    {ventas.map((v) => {
                      const ap = imputaciones.find((x) => x.ventaId === v.id);
                      return (
                        <tr key={v.id}>
                          <td>{v.codigoVenta}</td>
                          <td>{v.fecha && v.fecha.toDate ? v.fecha.toDate().toLocaleDateString("es-PY") : "—"}</td>
                          <td>{formatoGs(v.saldoPendiente)}</td>
                          <td>{ap ? formatoGs(ap.monto) : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p style={{ fontSize: 12, color: "var(--color-text-soft)" }}>El cobro se aplica primero a las ventas más antiguas.</p>
              <div className="form-grid-2">
                <div className="field">
                  <label>Monto a cobrar (Gs.) — pendiente {formatoGs(totalPendiente)}</label>
                  <input type="number" min="1" step="1" value={monto} onChange={(e) => setMonto(e.target.value)} />
                </div>
                <div className="field">
                  <label>Forma de pago</label>
                  <select value={metodo} onChange={(e) => setMetodo(e.target.value)}>
                    {Object.entries(METODOS_COBRO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
              </div>
              <SelectorCuentaBancaria metodo={metodo} sel={selBanco} etiqueta="Cuenta bancaria donde se acredita" />
              <div className="field">
                <label>Observaciones (opcional)</label>
                <input value={observaciones} onChange={(e) => setObservaciones(e.target.value)} placeholder="Ej: N° de transferencia, cheque..." />
              </div>
            </>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={onClose}>Cancelar</button>
          {ventas && ventas.length > 0 ? (
            <button type="button" className="btn btn-primary" style={{ width: "auto" }} disabled={saving} onClick={confirmar}>
              {saving ? "Registrando..." : `Registrar cobro ${formatoGs(montoNum)}`}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function CuentasCobrarPage({ currentUid, currentUserName, role }) {
  const clientes = useColeccionSimple("clientes");
  const [cobros, setCobros] = useState([]);
  const [cobrando, setCobrando] = useState(null);
  const [recienCobrado, setRecienCobrado] = useState(null);
  const [anulando, setAnulando] = useState(null);
  const [toast, setToast] = useState("");
  const puedeAnular = hasActionAccess(role, "finanzas.anular_cobro");

  useEffect(() => {
    const unsub = db.collection("cobros").orderBy("fecha", "desc").limit(100).onSnapshot(
      (snap) => setCobros(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error(err)
    );
    return () => unsub();
  }, []);

  const deudores = clientes
    .filter((c) => (c.saldoPendiente || 0) > 0)
    .sort((a, b) => b.saldoPendiente - a.saldoPendiente);
  const totalPendiente = deudores.reduce((a, c) => a + c.saldoPendiente, 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Cuentas a cobrar</h1>
          <p>Clientes con ventas a crédito pendientes. Cada cobro se aplica a las ventas más antiguas y genera un recibo.</p>
        </div>
      </div>

      <div className="card">
        <div className="card-body" style={{ paddingBottom: 0 }}>
          <p style={{ margin: 0, fontWeight: 600 }}>Total a cobrar: {formatoGs(totalPendiente)} · {deudores.length} clientes</p>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Cliente</th><th>RUC / C.I.</th><th>Teléfono</th><th>Saldo pendiente</th><th></th></tr></thead>
            <tbody>
              {deudores.length === 0 ? (
                <tr><td colSpan={5} style={{ color: "var(--color-text-soft)" }}>No hay saldos pendientes.</td></tr>
              ) : deudores.map((c) => (
                <tr key={c.id}>
                  <td>{c.nombre}</td>
                  <td>{c.ruc || "—"}</td>
                  <td>{c.telefono || "—"}</td>
                  <td>{formatoGs(c.saldoPendiente)}</td>
                  <td><button className="icon-btn" onClick={() => setCobrando(c)}>Cobrar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-header"><h3>Últimos cobros</h3></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Cobro</th><th>Fecha</th><th>Cliente</th><th>Forma</th><th>Monto</th><th>Ventas</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              {cobros.length === 0 ? (
                <tr><td colSpan={8} style={{ color: "var(--color-text-soft)" }}>Todavía no hay cobros.</td></tr>
              ) : cobros.map((c) => (
                <tr key={c.id} style={c.estado === "anulado" ? { opacity: 0.6 } : null}>
                  <td>{c.codigoCobro}</td>
                  <td>{c.fecha && c.fecha.toDate ? c.fecha.toDate().toLocaleString("es-PY") : "—"}</td>
                  <td>{c.clienteNombre}</td>
                  <td>{METODOS_COBRO[c.metodo] || c.metodo}</td>
                  <td>{formatoGs(c.monto)}</td>
                  <td>{(c.imputaciones || []).map((x) => x.codigoVenta).join(", ")}</td>
                  <td>
                    {c.estado === "anulado"
                      ? <span className="status-pill inactive" title={`${c.anuladoPorNombre || ""}: ${c.motivoAnulacion || ""}`}>Anulado</span>
                      : <span className="status-pill active">Vigente</span>}
                  </td>
                  <td>
                    <div className="row-actions">
                      <button className="icon-btn" onClick={() => generarReciboCobroPDF({ cobro: c })}>Recibo</button>
                      {puedeAnular && c.estado !== "anulado" ? <button className="icon-btn" onClick={() => setAnulando(c)}>Anular</button> : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {cobrando ? (
        <CobroModal
          cliente={cobrando}
          usuarioId={currentUid}
          usuarioNombre={currentUserName}
          onClose={() => setCobrando(null)}
          onListo={(cobro) => { setCobrando(null); setRecienCobrado(cobro); }}
        />
      ) : null}

      {anulando ? (
        <AnularDocumentoModal
          titulo={`Anular cobro ${anulando.codigoCobro}`}
          resumen={`${formatoGs(anulando.monto)} · ${anulando.clienteNombre}`}
          aviso={`Las ventas ${(anulando.imputaciones || []).map((x) => x.codigoVenta).join(", ")} vuelven a tener ese saldo pendiente y la deuda del cliente se restituye (las ventas que ya estén anuladas no recuperan deuda: solo se revierte el dinero cobrado).${anulando.cuentaBancariaId ? " También se revierte el ingreso en la cuenta bancaria." : ""}`}
          onClose={() => setAnulando(null)}
          onConfirmar={async (motivo) => {
            await anularCobro({ cobroId: anulando.id, motivo, usuarioId: currentUid, usuarioNombre: currentUserName });
            setAnulando(null);
            setToast("Cobro anulado.");
            setTimeout(() => setToast(""), 3000);
          }}
        />
      ) : null}

      {recienCobrado ? (
        <div className="modal-backdrop">
          <div className="modal">
            <div className="modal-header"><h3>Cobro registrado</h3></div>
            <div className="modal-body">
              <p style={{ marginTop: 0 }}><strong>{recienCobrado.codigoCobro}</strong> · {formatoGs(recienCobrado.monto)} · {recienCobrado.clienteNombre}</p>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={() => generarReciboCobroPDF({ cobro: recienCobrado })}>Imprimir recibo</button>
              <button type="button" className="btn btn-primary" style={{ width: "auto" }} onClick={() => setRecienCobrado(null)}>Listo</button>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Finanzas · Pagos a proveedores                                       */
/* Las compras a crédito (Recepción de mercadería con condición         */
/* "Crédito") quedan como facturas abiertas. Un pago se imputa a las    */
/* más próximas a vencer y es un registro inmutable (PG-000001).        */
/* ------------------------------------------------------------------ */

const METODOS_PAGO_PROV = { transferencia: "Transferencia", efectivo: "Efectivo", cheque: "Cheque", tarjeta: "Tarjeta" };

/** Facturas abiertas ordenadas: primero las que vencen antes (sin vencimiento al final), luego las más antiguas. */
function ordenarFacturasAbiertas(lista) {
  const seg = (r) => (r.fecha && r.fecha.seconds) || 0;
  return [...lista].sort((a, b) => {
    const va = a.fechaVencimiento || "9999-99-99";
    const vb = b.fechaVencimiento || "9999-99-99";
    if (va !== vb) return va < vb ? -1 : 1;
    return seg(a) - seg(b);
  });
}

function imputarPago(facturas, monto) {
  let resto = Math.round(Number(monto) || 0);
  const imputaciones = [];
  for (const f of facturas) {
    if (resto <= 0) break;
    const aplicar = Math.min(resto, f.saldoPendiente || 0);
    if (aplicar > 0) {
      imputaciones.push({
        recepcionId: f.id, codigoRecepcion: f.codigoRecepcion,
        numeroDocumento: f.numeroDocumento || null, monto: aplicar,
      });
      resto -= aplicar;
    }
  }
  return { imputaciones, sobrante: resto };
}

async function registrarPagoProveedor({ proveedorId, metodo, observaciones, imputaciones, usuarioId, usuarioNombre, cuentaBancariaId }) {
  const montoTotal = imputaciones.reduce((a, x) => a + x.monto, 0);
  if (!(montoTotal > 0)) throw new Error("El monto a pagar debe ser mayor a 0.");

  const contadorRef = db.collection("contadores").doc("pagosProveedores");
  const proveedorRef = db.collection("proveedores").doc(proveedorId);
  const pagoRef = db.collection("pagosProveedores").doc();
  const movRef = db.collection("movimientosFinancieros").doc();
  const recRefs = imputaciones.map((x) => db.collection("recepciones").doc(x.recepcionId));
  let resultado = null;

  await db.runTransaction(async (tx) => {
    const proveedorDoc = await tx.get(proveedorRef);
    const recDocs = await Promise.all(recRefs.map((r) => tx.get(r)));
    const contadorDoc = await tx.get(contadorRef);
    const ctxBanco = cuentaBancariaId ? await leerContextoBanco(tx, [cuentaBancariaId]) : null;

    if (!proveedorDoc.exists) throw new Error("El proveedor ya no existe.");
    recDocs.forEach((rd, i) => {
      if (!rd.exists) throw new Error("Una de las facturas ya no existe.");
      if ((rd.data().saldoPendiente || 0) < imputaciones[i].monto) {
        throw new Error(`La factura ${rd.data().codigoRecepcion} ya no tiene ese saldo (otro pago se registró). Cerrá y volvé a abrir el pago.`);
      }
    });

    const siguiente = (contadorDoc.exists ? contadorDoc.data().ultimo || 0 : 0) + 1;
    const codigoPago = "PG-" + String(siguiente).padStart(6, "0");

    recDocs.forEach((rd, i) => {
      tx.update(recRefs[i], {
        saldoPendiente: (rd.data().saldoPendiente || 0) - imputaciones[i].monto,
        actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
      });
    });

    const pago = {
      codigoPago,
      proveedorId,
      proveedorNombre: proveedorDoc.data().nombre,
      proveedorRuc: proveedorDoc.data().ruc || null,
      monto: montoTotal,
      metodo,
      observaciones: observaciones || null,
      imputaciones,
      usuarioId,
      usuarioNombre,
    };
    if (ctxBanco) {
      const mb = escribirMovBanco(tx, ctxBanco, cuentaBancariaId, {
        tipo: "pago", signo: -1, monto: montoTotal, concepto: `Pago ${codigoPago} · ${proveedorDoc.data().nombre}`,
        origen: "pago_proveedor", origenId: pagoRef.id, usuarioId, usuarioNombre,
      });
      pago.cuentaBancariaId = cuentaBancariaId;
      pago.cuentaBancariaNombre = ctxBanco.cuentas[cuentaBancariaId].data.nombre;
      pago.movimientoBancarioId = mb.id;
    }
    tx.set(contadorRef, { ultimo: siguiente }, { merge: true });
    tx.set(pagoRef, { ...pago, fecha: firebase.firestore.FieldValue.serverTimestamp() });
    tx.set(movRef, {
      tipo: "egreso",
      origen: "pago_proveedor",
      pagoId: pagoRef.id,
      codigoPago,
      proveedorId,
      concepto: `Pago ${codigoPago} · ${proveedorDoc.data().nombre}`,
      monto: montoTotal,
      metodo,
      cuentaBancariaId: cuentaBancariaId || null,
      usuarioId,
      usuarioNombre,
      fecha: firebase.firestore.FieldValue.serverTimestamp(),
    });
    resultado = { id: pagoRef.id, ...pago, fecha: null };
  });
  return resultado;
}

function generarComprobantePagoPDF({ pago }) {
  return generarReciboCobroPDF({
    modo: "pago",
    cobro: {
      codigoCobro: pago.codigoPago,
      clienteNombre: pago.proveedorNombre,
      clienteDocumento: pago.proveedorRuc,
      monto: pago.monto,
      metodo: pago.metodo,
      observaciones: pago.observaciones,
      estado: pago.estado,
      motivoAnulacion: pago.motivoAnulacion,
      usuarioNombre: pago.usuarioNombre,
      fecha: pago.fecha,
      fechaLocal: pago.fechaLocal,
      imputaciones: (pago.imputaciones || []).map((x) => ({
        codigoVenta: x.codigoRecepcion + (x.numeroDocumento ? ` - Factura ${x.numeroDocumento}` : ""),
        monto: x.monto,
      })),
    },
  });
}

function PagoProveedorModal({ proveedor, facturas, usuarioId, usuarioNombre, onClose, onListo }) {
  const abiertas = ordenarFacturasAbiertas(facturas);
  const totalPendiente = abiertas.reduce((a, f) => a + f.saldoPendiente, 0);
  const [monto, setMonto] = useState(String(totalPendiente));
  const [metodo, setMetodo] = useState("transferencia");
  const selBanco = useSeleccionCuentaBancaria(metodo);
  const [observaciones, setObservaciones] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const { imputaciones, sobrante } = imputarPago(abiertas, monto);
  const montoNum = Math.round(Number(monto) || 0);
  const hoy = new Date().toISOString().slice(0, 10);

  const confirmar = async () => {
    setError("");
    if (!(montoNum > 0)) return setError("Ingresá el monto a pagar.");
    if (sobrante > 0) return setError(`El monto supera la deuda (${formatoGs(totalPendiente)}).`);
    setSaving(true);
    try {
      const pago = await registrarPagoProveedor({
        proveedorId: proveedor.id, metodo, observaciones, imputaciones, usuarioId, usuarioNombre,
        cuentaBancariaId: metodo === "efectivo" ? null : (selBanco.cuentaId || null),
      });
      onListo({ ...pago, fechaLocal: new Date() });
    } catch (err) {
      console.error(err);
      setError(err.message || "No se pudo registrar el pago.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal">
        <div className="modal-header">
          <h3>Pagar a {proveedor.nombre}</h3>
          <button type="button" className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          {error ? <div className="form-error">{error}</div> : null}
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Compra</th><th>Factura</th><th>Vence</th><th>Saldo</th><th>Se paga</th></tr></thead>
              <tbody>
                {abiertas.map((f) => {
                  const ap = imputaciones.find((x) => x.recepcionId === f.id);
                  const vencida = f.fechaVencimiento && f.fechaVencimiento < hoy;
                  return (
                    <tr key={f.id}>
                      <td>{f.codigoRecepcion}</td>
                      <td>{f.numeroDocumento || "—"}</td>
                      <td style={vencida ? { color: "var(--color-danger)", fontWeight: 600 } : null}>{f.fechaVencimiento || "—"}{vencida ? " (vencida)" : ""}</td>
                      <td>{formatoGs(f.saldoPendiente)}</td>
                      <td>{ap ? formatoGs(ap.monto) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p style={{ fontSize: 12, color: "var(--color-text-soft)" }}>El pago se aplica primero a las facturas que vencen antes.</p>
          <div className="form-grid-2">
            <div className="field">
              <label>Monto a pagar (Gs.) — deuda {formatoGs(totalPendiente)}</label>
              <input type="number" min="1" step="1" value={monto} onChange={(e) => setMonto(e.target.value)} />
            </div>
            <div className="field">
              <label>Forma de pago</label>
              <select value={metodo} onChange={(e) => setMetodo(e.target.value)}>
                {Object.entries(METODOS_PAGO_PROV).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>
          <SelectorCuentaBancaria metodo={metodo} sel={selBanco} etiqueta="Cuenta bancaria desde la que se paga" />
          <div className="field">
            <label>Observaciones (opcional)</label>
            <input value={observaciones} onChange={(e) => setObservaciones(e.target.value)} placeholder="Ej: N° de transferencia, cheque..." />
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={onClose}>Cancelar</button>
          <button type="button" className="btn btn-primary" style={{ width: "auto" }} disabled={saving} onClick={confirmar}>
            {saving ? "Registrando..." : `Registrar pago ${formatoGs(montoNum)}`}
          </button>
        </div>
      </div>
    </div>
  );
}

function PagosProveedoresPage({ currentUid, currentUserName, role }) {
  const proveedores = useColeccionSimple("proveedores");
  const [facturas, setFacturas] = useState([]);   // recepciones a crédito con saldo
  const [pagos, setPagos] = useState([]);
  const [pagando, setPagando] = useState(null);
  const [recienPagado, setRecienPagado] = useState(null);
  const [anulando, setAnulando] = useState(null);
  const [toast, setToast] = useState("");
  const puedeAnular = hasActionAccess(role, "finanzas.anular_pago");

  useEffect(() => {
    const u1 = db.collection("recepciones").where("condicion", "==", "credito").onSnapshot(
      (snap) => setFacturas(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((r) => (r.saldoPendiente || 0) > 0)),
      (err) => console.error(err)
    );
    const u2 = db.collection("pagosProveedores").orderBy("fecha", "desc").limit(100).onSnapshot(
      (snap) => setPagos(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error(err)
    );
    return () => { u1(); u2(); };
  }, []);

  const hoy = new Date().toISOString().slice(0, 10);
  const porProveedor = {};
  facturas.forEach((f) => {
    const g = porProveedor[f.proveedorId] || (porProveedor[f.proveedorId] = { proveedorId: f.proveedorId, nombre: f.proveedorNombre, facturas: [], saldo: 0, vencido: 0, proximo: null });
    g.facturas.push(f);
    g.saldo += f.saldoPendiente;
    if (f.fechaVencimiento && f.fechaVencimiento < hoy) g.vencido += f.saldoPendiente;
    if (f.fechaVencimiento && (!g.proximo || f.fechaVencimiento < g.proximo)) g.proximo = f.fechaVencimiento;
  });
  const grupos = Object.values(porProveedor).sort((a, b) => b.saldo - a.saldo);
  const totalPagar = grupos.reduce((a, g) => a + g.saldo, 0);
  const totalVencido = grupos.reduce((a, g) => a + g.vencido, 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Pagos a proveedores</h1>
          <p>Compras a crédito pendientes de pago (se cargan en Recepción de mercadería con condición "Crédito"). Cada pago se aplica a las facturas que vencen antes.</p>
        </div>
      </div>

      <div className="card">
        <div className="card-body" style={{ paddingBottom: 0 }}>
          <p style={{ margin: 0, fontWeight: 600 }}>
            Total a pagar: {formatoGs(totalPagar)} · {grupos.length} proveedores
            {totalVencido > 0 ? <span style={{ color: "var(--color-danger)" }}> · vencido: {formatoGs(totalVencido)}</span> : null}
          </p>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Proveedor</th><th>Facturas</th><th>Próx. vencimiento</th><th>Saldo</th><th></th></tr></thead>
            <tbody>
              {grupos.length === 0 ? (
                <tr><td colSpan={5} style={{ color: "var(--color-text-soft)" }}>No hay deudas con proveedores.</td></tr>
              ) : grupos.map((g) => (
                <tr key={g.proveedorId}>
                  <td>{g.nombre}</td>
                  <td>{g.facturas.length}</td>
                  <td style={g.proximo && g.proximo < hoy ? { color: "var(--color-danger)", fontWeight: 600 } : null}>{g.proximo || "—"}</td>
                  <td>{formatoGs(g.saldo)}</td>
                  <td>
                    <button className="icon-btn" onClick={() => setPagando({ proveedor: proveedores.find((p) => p.id === g.proveedorId) || { id: g.proveedorId, nombre: g.nombre }, facturas: g.facturas })}>
                      Pagar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-header"><h3>Últimos pagos</h3></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Pago</th><th>Fecha</th><th>Proveedor</th><th>Forma</th><th>Monto</th><th>Facturas</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              {pagos.length === 0 ? (
                <tr><td colSpan={8} style={{ color: "var(--color-text-soft)" }}>Todavía no hay pagos.</td></tr>
              ) : pagos.map((p) => (
                <tr key={p.id} style={p.estado === "anulado" ? { opacity: 0.6 } : null}>
                  <td>{p.codigoPago}</td>
                  <td>{p.fecha && p.fecha.toDate ? p.fecha.toDate().toLocaleString("es-PY") : "—"}</td>
                  <td>{p.proveedorNombre}</td>
                  <td>{METODOS_PAGO_PROV[p.metodo] || p.metodo}</td>
                  <td>{formatoGs(p.monto)}</td>
                  <td>{(p.imputaciones || []).map((x) => x.codigoRecepcion).join(", ")}</td>
                  <td>
                    {p.estado === "anulado"
                      ? <span className="status-pill inactive" title={`${p.anuladoPorNombre || ""}: ${p.motivoAnulacion || ""}`}>Anulado</span>
                      : <span className="status-pill active">Vigente</span>}
                  </td>
                  <td>
                    <div className="row-actions">
                      <button className="icon-btn" onClick={() => generarComprobantePagoPDF({ pago: p })}>Comprobante</button>
                      {puedeAnular && p.estado !== "anulado" ? <button className="icon-btn" onClick={() => setAnulando(p)}>Anular</button> : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {pagando ? (
        <PagoProveedorModal
          proveedor={pagando.proveedor}
          facturas={pagando.facturas}
          usuarioId={currentUid}
          usuarioNombre={currentUserName}
          onClose={() => setPagando(null)}
          onListo={(pago) => { setPagando(null); setRecienPagado(pago); }}
        />
      ) : null}

      {anulando ? (
        <AnularDocumentoModal
          titulo={`Anular pago ${anulando.codigoPago}`}
          resumen={`${formatoGs(anulando.monto)} · ${anulando.proveedorNombre}`}
          aviso={`Las facturas ${(anulando.imputaciones || []).map((x) => x.codigoRecepcion).join(", ")} vuelven a tener ese saldo pendiente de pago.${anulando.cuentaBancariaId ? " También se revierte el débito en la cuenta bancaria." : ""}`}
          onClose={() => setAnulando(null)}
          onConfirmar={async (motivo) => {
            await anularPagoProveedor({ pagoId: anulando.id, motivo, usuarioId: currentUid, usuarioNombre: currentUserName });
            setAnulando(null);
            setToast("Pago anulado.");
            setTimeout(() => setToast(""), 3000);
          }}
        />
      ) : null}
      {toast ? <div className="toast">{toast}</div> : null}

      {recienPagado ? (
        <div className="modal-backdrop">
          <div className="modal">
            <div className="modal-header"><h3>Pago registrado</h3></div>
            <div className="modal-body">
              <p style={{ marginTop: 0 }}><strong>{recienPagado.codigoPago}</strong> · {formatoGs(recienPagado.monto)} · {recienPagado.proveedorNombre}</p>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={() => generarComprobantePagoPDF({ pago: recienPagado })}>Imprimir comprobante</button>
              <button type="button" className="btn btn-primary" style={{ width: "auto" }} onClick={() => setRecienPagado(null)}>Listo</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Facturación · Vendedores y comisiones (v0.23.0)                      */
/* Maestro de vendedores (con % de comisión) y reporte de ventas y      */
/* comisiones por período. La comisión de cada venta se calcula con el  */
/* % que tenía el vendedor al momento de vender.                        */
/* ------------------------------------------------------------------ */

function VendedoresReporteTab({ empresaNombre, logoDataUrl }) {
  const [[desde, hasta], setRango] = useState(PRESETS_PERIODO.mes());
  const [base, setBase] = useState("sinIva");
  const [ventas, setVentas] = useState(null);
  const [detalleId, setDetalleId] = useState("");
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    if (!desde || !hasta || desde > hasta) { setVentas([]); return; }
    setVentas(null); setAviso(""); setDetalleId("");
    db.collection("ventas").where("fecha", ">=", tsInicio(desde)).where("fecha", "<=", tsFin(hasta)).orderBy("fecha", "desc").limit(5000).get()
      .then((snap) => {
        setVentas(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        if (snap.size >= 5000) setAviso("Hay más de 5.000 ventas en el período: se muestran las 5.000 más recientes. Acotá las fechas.");
      })
      .catch((err) => { console.error(err); setVentas([]); setAviso("No se pudieron leer las ventas (revisá tus permisos)."); });
  }, [desde, hasta]);

  const lista = ventas || [];
  const validas = lista.filter((v) => v.estado === "emitida");
  const anuladas = lista.length - validas.length;
  const conComision = validas.map((v) => {
    const iva = (v.liquidacionIva || calcularLiquidacionIva(v.items || [], v.descuento)).totalIva || 0;
    const neto = (v.total || 0) - iva;
    const baseCom = base === "sinIva" ? neto : (v.total || 0);
    const pct = Number(v.comisionPct) || 0;
    return { ...v, neto, comision: Math.round(baseCom * pct / 100), vendedorKey: v.vendedorId || "_sin" };
  });

  const mapa = {};
  conComision.forEach((v) => {
    const g = mapa[v.vendedorKey] || (mapa[v.vendedorKey] = { key: v.vendedorKey, vendedor: v.vendedorId ? (v.vendedorNombre || "—") : "Sin vendedor asignado", ventas: 0, total: 0, neto: 0, comision: 0 });
    g.ventas += 1; g.total += v.total || 0; g.neto += v.neto; g.comision += v.comision;
  });
  const filas = Object.values(mapa).sort((a, b) => b.total - a.total).map((g) => ({
    ...g, promedio: g.ventas ? g.total / g.ventas : 0, pctProm: (base === "sinIva" ? g.neto : g.total) ? (g.comision / (base === "sinIva" ? g.neto : g.total)) * 100 : 0,
  }));
  const totales = {
    vendedor: "TOTAL", ventas: filas.reduce((a, f) => a + f.ventas, 0), total: filas.reduce((a, f) => a + f.total, 0),
    neto: filas.reduce((a, f) => a + f.neto, 0), comision: filas.reduce((a, f) => a + f.comision, 0),
  };
  const columnas = [
    { key: "vendedor", label: "Vendedor", tipo: "txt" },
    { key: "ventas", label: "N° de ventas", tipo: "num" },
    { key: "total", label: "Total vendido (con IVA)", tipo: "gs" },
    { key: "neto", label: "Total sin IVA", tipo: "gs" },
    { key: "promedio", label: "Ticket promedio", tipo: "gs" },
    { key: "pctProm", label: "Comisión %", tipo: "pct" },
    { key: "comision", label: "Comisión (Gs.)", tipo: "gs" },
  ];
  const baseTxt = base === "sinIva" ? "comisión sobre el total sin IVA" : "comisión sobre el total con IVA";
  const nombreArchivo = `ventas-por-vendedor_${desde}_${hasta}`;
  const subtitulo = `Período ${desde.split("-").reverse().join("/")} al ${hasta.split("-").reverse().join("/")} · ${baseTxt}`;
  const detalle = detalleId ? conComision.filter((v) => v.vendedorKey === detalleId) : [];
  const fmtFecha = (t) => (t && t.toDate ? t.toDate().toLocaleString("es-PY") : "—");

  return (
    <div>
      <div className="card">
        <div className="card-body">
          <ReporteFiltroPeriodo desde={desde} hasta={hasta} onCambiar={(d, h) => setRango([d, h])} />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end", marginTop: 12 }}>
            <div className="field" style={{ maxWidth: 300, marginBottom: 0 }}>
              <label>Calcular la comisión sobre</label>
              <select value={base} onChange={(e) => setBase(e.target.value)}>
                <option value="sinIva">Total de la venta sin IVA</option>
                <option value="conIva">Total de la venta con IVA</option>
              </select>
            </div>
            <ReporteAcciones
              deshabilitado={!ventas || filas.length === 0}
              onExcel={() => exportarReporteExcel({ nombreArchivo, hoja: "Vendedores", columnas, filas, totales })}
              onPdf={() => exportarReportePDF({ nombreArchivo, titulo: "Ventas y comisiones por vendedor", subtitulo, columnas, filas, totales, empresaNombre, logoDataUrl, horizontal: true })}
            />
          </div>
          {aviso ? <div className="form-error" style={{ marginTop: 10 }}>{aviso}</div> : null}
        </div>
      </div>

      <ReporteKpis items={[
        { label: "Total vendido", value: formatoGs(totales.total), sub: `${validas.length} ventas${anuladas ? ` · ${anuladas} anuladas (no cuentan)` : ""}` },
        { label: "Comisiones del período", value: formatoGs(totales.comision) },
        { label: "Vendedores con ventas", value: String(filas.filter((f) => f.key !== "_sin").length) },
      ]} />

      <div className="card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>{columnas.map((c) => <th key={c.key} style={c.tipo !== "txt" ? { textAlign: "right" } : null}>{c.label}</th>)}<th></th></tr>
            </thead>
            <tbody>
              {ventas === null ? (
                <tr><td colSpan={columnas.length + 1}>Cargando...</td></tr>
              ) : filas.length === 0 ? (
                <tr><td colSpan={columnas.length + 1} style={{ color: "var(--color-text-soft)" }}>Sin ventas en el período elegido.</td></tr>
              ) : filas.map((f) => (
                <tr key={f.key}>
                  {columnas.map((c) => <td key={c.key} style={c.tipo !== "txt" ? { textAlign: "right" } : null}>{formatearCeldaReporte(c, f[c.key])}</td>)}
                  <td><button className="icon-btn" onClick={() => setDetalleId(detalleId === f.key ? "" : f.key)}>{detalleId === f.key ? "Ocultar" : "Ver ventas"}</button></td>
                </tr>
              ))}
            </tbody>
            {filas.length > 0 ? (
              <tfoot><tr>{columnas.map((c) => <td key={c.key} style={{ fontWeight: 700, ...(c.tipo !== "txt" ? { textAlign: "right" } : null) }}>{formatearCeldaReporte(c, totales[c.key])}</td>)}<td></td></tr></tfoot>
            ) : null}
          </table>
        </div>
        <div className="card-body" style={{ fontSize: 12, color: "var(--color-text-soft)" }}>
          La comisión de cada venta usa el porcentaje que tenía el vendedor cuando se hizo la venta. Las ventas a crédito cuentan completas, aunque todavía no estén cobradas.
        </div>
      </div>

      {detalleId ? (
        <div className="card" style={{ marginTop: 12 }}>
          <div className="card-header"><h3>Ventas de {(filas.find((f) => f.key === detalleId) || {}).vendedor}</h3></div>
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Venta</th><th>Fecha</th><th>Cliente</th><th style={{ textAlign: "right" }}>Total</th><th style={{ textAlign: "right" }}>% com.</th><th style={{ textAlign: "right" }}>Comisión</th></tr></thead>
              <tbody>
                {detalle.map((v) => (
                  <tr key={v.id}>
                    <td>{v.codigoVenta}</td><td>{fmtFecha(v.fecha)}</td><td>{v.clienteNombre || "Consumidor final"}</td>
                    <td style={{ textAlign: "right" }}>{nfRep(v.total)}</td>
                    <td style={{ textAlign: "right" }}>{Number(v.comisionPct) || 0} %</td>
                    <td style={{ textAlign: "right" }}>{nfRep(v.comision)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function VendedoresPage({ role, empresaNombre, logoDataUrl }) {
  const [tab, setTab] = useState("reporte");
  if (!hasActionAccess(role, "facturacion.vendedores")) {
    return (
      <div className="card"><div className="card-body">Esta sección es solo para administración y gerencia.</div></div>
    );
  }
  return (
    <div>
      <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
        {[["reporte", "Ventas y comisiones"], ["maestro", "Vendedores"]].map(([k, t]) => (
          <button key={k} type="button" className={"btn " + (tab === k ? "btn-primary" : "btn-secondary")} style={{ width: "auto" }} onClick={() => setTab(k)}>{t}</button>
        ))}
      </div>
      {tab === "reporte" ? (
        <div>
          <div className="page-header">
            <div>
              <h1>Ventas y comisiones por vendedor</h1>
              <p>Cada venta del punto de venta puede asignarse a un vendedor. Acá se ve cuánto vendió cada uno y su comisión.</p>
            </div>
          </div>
          <VendedoresReporteTab empresaNombre={empresaNombre} logoDataUrl={logoDataUrl} />
        </div>
      ) : (
        <MaestroCRUD
          collectionName="vendedores"
          title="Vendedores"
          description="Personas que venden y cobran comisión. Se eligen en el punto de venta al registrar cada venta. Cambiar el porcentaje solo afecta a las ventas nuevas."
          fields={[
            { name: "nombre", label: "Nombre", required: true },
            { name: "documento", label: "C.I." },
            { name: "telefono", label: "Teléfono" },
            { name: "comisionPct", label: "Comisión (% sobre la venta)", type: "number", required: true, default: "0" },
          ]}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Anulación de cobros y de pagos a proveedores (v0.21.0)              */
/* Operación inversa: restituye los saldos de las ventas / facturas,   */
/* revierte el movimiento bancario (si lo hubo) y deja constancia.     */
/* El documento original no se borra: queda marcado como anulado.      */
/* ------------------------------------------------------------------ */

async function anularCobro({ cobroId, motivo, usuarioId, usuarioNombre }) {
  const cobroRef = db.collection("cobros").doc(cobroId);
  const movRef = db.collection("movimientosFinancieros").doc();

  await db.runTransaction(async (tx) => {
    const cobroDoc = await tx.get(cobroRef);
    if (!cobroDoc.exists) throw new Error("El cobro ya no existe.");
    const c = cobroDoc.data();
    if (c.estado === "anulado") throw new Error("Este cobro ya está anulado.");

    const ventaRefs = (c.imputaciones || []).map((x) => db.collection("ventas").doc(x.ventaId));
    const ventaDocs = await Promise.all(ventaRefs.map((r) => tx.get(r)));
    const clienteRef = db.collection("clientes").doc(c.clienteId);
    const clienteDoc = await tx.get(clienteRef);
    const ctxBanco = c.cuentaBancariaId ? await leerContextoBanco(tx, [c.cuentaBancariaId], { permitirInactivas: true }) : null;

    ventaDocs.forEach((vd) => {
      if (!vd.exists) throw new Error("Una de las ventas del cobro ya no existe.");
    });

    // Las ventas ya anuladas no vuelven a tener deuda (la anulación de la venta
    // ya canceló ese saldo): para ellas solo se revierte el dinero cobrado.
    let restituir = 0;
    ventaDocs.forEach((vd, i) => {
      if (vd.data().estado !== "emitida") return;
      restituir += c.imputaciones[i].monto;
      tx.update(ventaRefs[i], {
        saldoPendiente: (vd.data().saldoPendiente || 0) + c.imputaciones[i].monto,
        actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
      });
    });
    if (clienteDoc.exists && restituir > 0) {
      tx.update(clienteRef, {
        saldoPendiente: (clienteDoc.data().saldoPendiente || 0) + restituir,
        actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
      });
    }
    if (ctxBanco) {
      escribirMovBanco(tx, ctxBanco, c.cuentaBancariaId, {
        tipo: "anulacion_cobro", signo: -1, monto: c.monto, concepto: `Anulación de cobro ${c.codigoCobro} · ${c.clienteNombre}`,
        origen: "anulacion_cobro", origenId: cobroId, usuarioId, usuarioNombre,
      });
    }
    tx.set(movRef, {
      tipo: "egreso",
      origen: "anulacion_cobro",
      cobroId,
      codigoCobro: c.codigoCobro,
      clienteId: c.clienteId,
      concepto: `Anulación de cobro ${c.codigoCobro} · ${c.clienteNombre}`,
      monto: c.monto,
      metodo: c.metodo,
      cuentaBancariaId: c.cuentaBancariaId || null,
      usuarioId,
      usuarioNombre,
      fecha: firebase.firestore.FieldValue.serverTimestamp(),
    });
    tx.update(cobroRef, {
      estado: "anulado",
      motivoAnulacion: motivo,
      anuladoPorId: usuarioId,
      anuladoPorNombre: usuarioNombre,
      anuladoEn: firebase.firestore.FieldValue.serverTimestamp(),
    });
  });
}

async function anularPagoProveedor({ pagoId, motivo, usuarioId, usuarioNombre }) {
  const pagoRef = db.collection("pagosProveedores").doc(pagoId);
  const movRef = db.collection("movimientosFinancieros").doc();

  await db.runTransaction(async (tx) => {
    const pagoDoc = await tx.get(pagoRef);
    if (!pagoDoc.exists) throw new Error("El pago ya no existe.");
    const p = pagoDoc.data();
    if (p.estado === "anulado") throw new Error("Este pago ya está anulado.");

    const recRefs = (p.imputaciones || []).map((x) => db.collection("recepciones").doc(x.recepcionId));
    const recDocs = await Promise.all(recRefs.map((r) => tx.get(r)));
    const ctxBanco = p.cuentaBancariaId ? await leerContextoBanco(tx, [p.cuentaBancariaId], { permitirInactivas: true }) : null;

    recDocs.forEach((rd) => {
      if (!rd.exists) throw new Error("Una de las facturas del pago ya no existe.");
    });

    recDocs.forEach((rd, i) => {
      tx.update(recRefs[i], {
        saldoPendiente: (rd.data().saldoPendiente || 0) + p.imputaciones[i].monto,
        actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
      });
    });
    if (ctxBanco) {
      escribirMovBanco(tx, ctxBanco, p.cuentaBancariaId, {
        tipo: "anulacion_pago", signo: 1, monto: p.monto, concepto: `Anulación de pago ${p.codigoPago} · ${p.proveedorNombre}`,
        origen: "anulacion_pago", origenId: pagoId, usuarioId, usuarioNombre,
      });
    }
    tx.set(movRef, {
      tipo: "ingreso",
      origen: "anulacion_pago",
      pagoId,
      codigoPago: p.codigoPago,
      proveedorId: p.proveedorId,
      concepto: `Anulación de pago ${p.codigoPago} · ${p.proveedorNombre}`,
      monto: p.monto,
      metodo: p.metodo,
      cuentaBancariaId: p.cuentaBancariaId || null,
      usuarioId,
      usuarioNombre,
      fecha: firebase.firestore.FieldValue.serverTimestamp(),
    });
    tx.update(pagoRef, {
      estado: "anulado",
      motivoAnulacion: motivo,
      anuladoPorId: usuarioId,
      anuladoPorNombre: usuarioNombre,
      anuladoEn: firebase.firestore.FieldValue.serverTimestamp(),
    });
  });
}

/** Ventana de confirmación con motivo, común a cobros y pagos. */
function AnularDocumentoModal({ titulo, resumen, aviso, onClose, onConfirmar }) {
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const confirmar = async () => {
    setError("");
    if (motivo.trim().length < 3) return setError("Escribí el motivo de la anulación.");
    setSaving(true);
    try {
      await onConfirmar(motivo.trim());
    } catch (err) {
      console.error(err);
      setError(err.message || "No se pudo anular.");
      setSaving(false);
    }
  };
  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget && !saving) onClose(); }}>
      <div className="modal">
        <div className="modal-header">
          <h3>{titulo}</h3>
          <button type="button" className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          {error ? <div className="form-error">{error}</div> : null}
          <p style={{ marginTop: 0, fontWeight: 600 }}>{resumen}</p>
          <p style={{ fontSize: 13, color: "var(--color-text-soft)" }}>{aviso}</p>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Motivo de la anulación</label>
            <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej: cobro cargado al cliente equivocado, error de monto..." autoFocus />
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={onClose}>Cancelar</button>
          <button type="button" className="btn btn-primary" style={{ width: "auto" }} disabled={saving} onClick={confirmar}>{saving ? "Anulando..." : "Anular"}</button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Stock · Salidas de mercadería (obsequios y probadores) — v0.20.0     */
/* Registra productos que salen del depósito sin venta, descuenta el    */
/* stock y emite un documento A4 para el legajo administrativo.         */
/* ------------------------------------------------------------------ */

const TIPOS_SALIDA = { obsequio: "Obsequio", probador: "Probador / muestra" };

async function crearSalidaProductos({
  tipo, depositoId, items, destinatario, destinatarioDocumento, motivo, autorizadoPor, observaciones, usuarioId, usuarioNombre,
}) {
  if (!TIPOS_SALIDA[tipo]) throw new Error("Elegí el tipo de salida.");
  if (!depositoId) throw new Error("Elegí el depósito de salida.");
  const ids = items.map((it) => it.productoId);
  if (new Set(ids).size !== ids.length) throw new Error("Hay un producto repetido. Sumá las cantidades en una sola línea.");

  const contadorRef = db.collection("contadores").doc("salidasProductos");
  const contadorMovRef = db.collection("contadores").doc("movimientosStock");
  const salidaRef = db.collection("salidasProductos").doc();
  const productoRefs = items.map((it) => db.collection("productos").doc(it.productoId));
  let resultado = null;

  await db.runTransaction(async (tx) => {
    const productoDocs = await Promise.all(productoRefs.map((r) => tx.get(r)));
    const contadorDoc = await tx.get(contadorRef);
    const contadorMovDoc = await tx.get(contadorMovRef);

    const siguiente = (contadorDoc.exists ? contadorDoc.data().ultimo || 0 : 0) + 1;
    let siguienteMov = contadorMovDoc.exists ? contadorMovDoc.data().ultimo || 0 : 0;
    const codigoSalida = "SL-" + String(siguiente).padStart(6, "0");
    const itemsGuardados = [];

    items.forEach((it, idx) => {
      const pd = productoDocs[idx];
      if (!pd.exists) throw new Error("Uno de los productos ya no existe.");
      const p = pd.data();
      const stockPorDeposito = { ...(p.stockPorDeposito || {}) };
      const actual = stockPorDeposito[depositoId] || 0;
      if (actual < it.cantidad) {
        throw new Error(`Stock insuficiente de "${p.nombre}" en el depósito (hay ${actual}, se pidió ${it.cantidad}).`);
      }
      stockPorDeposito[depositoId] = actual - it.cantidad;
      const stockTotal = Object.values(stockPorDeposito).reduce((a, b) => a + b, 0);
      tx.update(productoRefs[idx], { stockPorDeposito, stockTotal, actualizadoEn: firebase.firestore.FieldValue.serverTimestamp() });

      siguienteMov += 1;
      tx.set(db.collection("movimientosStock").doc(), {
        codigoMovimiento: "M-" + String(siguienteMov).padStart(6, "0"),
        tipo: "egreso",
        productoId: it.productoId,
        depositoOrigenId: depositoId,
        depositoDestinoId: null,
        cantidad: it.cantidad,
        motivo: `${TIPOS_SALIDA[tipo]} ${codigoSalida}`,
        salidaId: salidaRef.id,
        codigoSalida,
        usuarioId,
        usuarioNombre,
        fecha: firebase.firestore.FieldValue.serverTimestamp(),
      });

      const costo = typeof p.costoUltimo === "number" ? p.costoUltimo : null;
      itemsGuardados.push({
        productoId: it.productoId,
        codigoInterno: p.codigoInterno || "",
        nombreProducto: p.nombre,
        cantidad: it.cantidad,
        costoUnitario: costo,
        subtotalCosto: costo !== null ? costo * it.cantidad : null,
      });
    });

    const salida = {
      codigoSalida,
      tipo,
      depositoId,
      items: itemsGuardados,
      totalUnidades: itemsGuardados.reduce((a, it) => a + it.cantidad, 0),
      totalCosto: itemsGuardados.reduce((a, it) => a + (it.subtotalCosto || 0), 0),
      itemsSinCosto: itemsGuardados.filter((it) => it.costoUnitario === null).length,
      destinatario: destinatario || null,
      destinatarioDocumento: destinatarioDocumento || null,
      motivo,
      autorizadoPor,
      observaciones: observaciones || null,
      estado: "emitida",
      usuarioId,
      usuarioNombre,
    };
    tx.set(contadorRef, { ultimo: siguiente }, { merge: true });
    tx.set(contadorMovRef, { ultimo: siguienteMov }, { merge: true });
    tx.set(salidaRef, { ...salida, fecha: firebase.firestore.FieldValue.serverTimestamp() });
    resultado = { id: salidaRef.id, ...salida, fecha: null };
  });
  return resultado;
}

async function anularSalidaProductos({ salidaId, motivo, usuarioId, usuarioNombre }) {
  const salidaRef = db.collection("salidasProductos").doc(salidaId);
  const contadorMovRef = db.collection("contadores").doc("movimientosStock");

  await db.runTransaction(async (tx) => {
    const salidaDoc = await tx.get(salidaRef);
    if (!salidaDoc.exists) throw new Error("La salida ya no existe.");
    const s = salidaDoc.data();
    if (s.estado !== "emitida") throw new Error("Esta salida ya está anulada.");
    const productoRefs = (s.items || []).map((it) => db.collection("productos").doc(it.productoId));
    const productoDocs = await Promise.all(productoRefs.map((r) => tx.get(r)));
    const contadorMovDoc = await tx.get(contadorMovRef);
    let siguienteMov = contadorMovDoc.exists ? contadorMovDoc.data().ultimo || 0 : 0;

    (s.items || []).forEach((it, idx) => {
      const pd = productoDocs[idx];
      if (!pd.exists) return;
      const stockPorDeposito = { ...(pd.data().stockPorDeposito || {}) };
      stockPorDeposito[s.depositoId] = (stockPorDeposito[s.depositoId] || 0) + it.cantidad;
      const stockTotal = Object.values(stockPorDeposito).reduce((a, b) => a + b, 0);
      tx.update(productoRefs[idx], { stockPorDeposito, stockTotal, actualizadoEn: firebase.firestore.FieldValue.serverTimestamp() });
      siguienteMov += 1;
      tx.set(db.collection("movimientosStock").doc(), {
        codigoMovimiento: "M-" + String(siguienteMov).padStart(6, "0"),
        tipo: "ingreso",
        productoId: it.productoId,
        depositoOrigenId: null,
        depositoDestinoId: s.depositoId,
        cantidad: it.cantidad,
        motivo: `Anulación de salida ${s.codigoSalida}`,
        salidaId,
        codigoSalida: s.codigoSalida,
        usuarioId,
        usuarioNombre,
        fecha: firebase.firestore.FieldValue.serverTimestamp(),
      });
    });
    tx.set(contadorMovRef, { ultimo: siguienteMov }, { merge: true });
    tx.update(salidaRef, {
      estado: "anulada",
      motivoAnulacion: motivo,
      anuladaPorId: usuarioId,
      anuladaPorNombre: usuarioNombre,
      anuladaEn: firebase.firestore.FieldValue.serverTimestamp(),
    });
  });
}

/** Documento A4 de salida de mercadería (obsequio / probador) para el legajo administrativo. */
async function generarSalidaProductosPDF({ salida, nombreDeposito }) {
  let empresa = {};
  let sucursal = {};
  try {
    const cfg = await db.collection("configuracion").doc("general").get();
    if (cfg.exists) empresa = cfg.data();
  } catch (e) { console.warn(e); }
  try {
    const sn = await db.collection("sucursales").get();
    const lista = sn.docs.map((d) => d.data()).filter((s) => s.activo !== false);
    sucursal = lista.find((s) => s.predeterminada) || lista[0] || {};
  } catch (e) { console.warn(e); }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const L = 10, R = 200, ANCHO = R - L, PIE_Y = 287;
  const nf = (v) => Number(v || 0).toLocaleString("es-PY");
  const p2 = (x) => String(x).padStart(2, "0");
  const logoDataUrl = empresa.logoDataUrl || "";
  const wEtq = (etq) => { doc.setFont(undefined, "bold"); return doc.getTextWidth(etq) + 2; };
  const tipoTxt = TIPOS_SALIDA[salida.tipo] || salida.tipo;
  const fecha = salida.fecha && salida.fecha.toDate ? salida.fecha.toDate() : (salida.fechaLocal || new Date());
  const fechaTxt = `${p2(fecha.getDate())}/${p2(fecha.getMonth() + 1)}/${fecha.getFullYear()} ${p2(fecha.getHours())}:${p2(fecha.getMinutes())}`;

  doc.setLineWidth(0.3);
  doc.setDrawColor(0);

  // Franja superior
  doc.rect(L, 10, ANCHO, 6);
  doc.setFont(undefined, "bold");
  doc.setFontSize(8.5);
  doc.text("COMPROBANTE DE SALIDA DE MERCADERÍA — DOCUMENTO INTERNO SIN VALIDEZ FISCAL", (L + R) / 2, 14.2, { align: "center" });

  // Empresa (izq) y número (der)
  const yEmp = 16, altoEmp = 38, xDiv = 135;
  doc.rect(L, yEmp, ANCHO, altoEmp);
  doc.line(xDiv, yEmp, xDiv, yEmp + altoEmp);
  let y = yEmp + 4;
  if (logoDataUrl) {
    const dims = await obtenerDimensionesImagen(logoDataUrl);
    if (dims && dims.w > 0) {
      let w = 38, h = w * (dims.h / dims.w);
      if (h > 16) { h = 16; w = h * (dims.w / dims.h); }
      doc.addImage(logoDataUrl, /^data:image\/jpe?g/i.test(logoDataUrl) ? "JPEG" : "PNG", L + 3, y, w, h);
      y += h + 3;
    }
  }
  doc.setFont(undefined, "bold");
  doc.setFontSize(10);
  doc.text(empresa.empresaNombre || "", L + 3, y + 1);
  y += 5;
  doc.setFontSize(8);
  const lineaEmpresa = (etq, val) => {
    if (!val) return;
    const t = doc.splitTextToSize(val, xDiv - L - 8 - wEtq(etq));
    const x = L + 3 + wEtq(etq);
    doc.setFont(undefined, "bold"); doc.text(etq, L + 3, y);
    doc.setFont(undefined, "normal"); doc.text(t, x, y);
    y += 3.6 * t.length;
  };
  lineaEmpresa("Dirección:", sucursal.direccion || empresa.empresaDireccion);
  lineaEmpresa("Ciudad:", empresa.empresaCiudad);
  lineaEmpresa("Teléfono:", empresa.empresaTelefono);

  doc.setFontSize(8.5);
  if (empresa.empresaRuc) {
    doc.setFont(undefined, "bold"); doc.text("RUC:", xDiv + 4, yEmp + 6);
    doc.setFont(undefined, "normal"); doc.text(String(empresa.empresaRuc), xDiv + 14, yEmp + 6);
  }
  doc.setFont(undefined, "bold");
  doc.setFontSize(11.5);
  doc.text("SALIDA DE MERCADERÍA", xDiv + 4, yEmp + 19);
  doc.setFontSize(10);
  doc.text(tipoTxt.toUpperCase(), xDiv + 4, yEmp + 26);
  doc.setFontSize(12);
  doc.text(salida.codigoSalida, xDiv + 4, yEmp + 34);

  // Datos de la salida
  const yDat = yEmp + altoEmp + 1.5;
  let yc = yDat + 5;
  doc.setFontSize(8.5);
  const bloque = [];
  const linea = (etq, val, max) => {
    if (val === null || val === undefined || val === "") return;
    bloque.push({ etq, lines: doc.splitTextToSize(String(val), (max || ANCHO) - 10 - wEtq(etq)) });
  };
  doc.setFont(undefined, "bold");
  linea("Fecha de salida:", fechaTxt);
  linea("Depósito de salida:", nombreDeposito);
  linea("Tipo de salida:", tipoTxt);
  linea(salida.tipo === "obsequio" ? "Entregado a:" : "Destino:", salida.destinatario);
  linea("C.I. / RUC:", salida.destinatarioDocumento);
  linea("Motivo / justificación:", salida.motivo);
  linea("Autorizado por:", salida.autorizadoPor);
  linea("Registrado por:", salida.usuarioNombre);
  const altoDat = 4 + bloque.reduce((a, b) => a + 4.2 * b.lines.length, 0) + 2;
  doc.rect(L, yDat, ANCHO, altoDat);
  bloque.forEach((b) => {
    const x = L + 3 + wEtq(b.etq);
    doc.setFont(undefined, "bold"); doc.text(b.etq, L + 3, yc);
    doc.setFont(undefined, "normal"); doc.text(b.lines, x, yc);
    yc += 4.2 * b.lines.length;
  });

  // Detalle
  const filas = (salida.items || []).map((it, i) => [
    String(i + 1),
    it.codigoInterno || "",
    it.nombreProducto || "",
    nf(it.cantidad),
    it.costoUnitario !== null && it.costoUnitario !== undefined ? nf(it.costoUnitario) : "—",
    it.subtotalCosto !== null && it.subtotalCosto !== undefined ? nf(it.subtotalCosto) : "—",
  ]);
  const altoCierre = 78; // totales + observaciones + firmas
  doc.autoTable({
    startY: yDat + altoDat + 3,
    head: [["N°", "Código", "Descripción", "Cantidad", "Costo unitario (Gs.)", "Costo total (Gs.)"]],
    body: filas,
    foot: [["", "", "TOTAL", nf(salida.totalUnidades), "", nf(salida.totalCosto)]],
    showFoot: "lastPage",
    theme: "grid",
    margin: { left: L, right: 210 - R, bottom: 297 - PIE_Y + 4 },
    styles: { fontSize: 8, cellPadding: 1.6, lineColor: [0, 0, 0], lineWidth: 0.2, textColor: 0, valign: "middle" },
    headStyles: { fillColor: [235, 235, 235], textColor: 0, halign: "center", fontStyle: "bold" },
    footStyles: { fillColor: [245, 245, 245], textColor: 0, fontStyle: "bold" },
    columnStyles: {
      0: { cellWidth: 10, halign: "center" },
      1: { cellWidth: 24 },
      3: { cellWidth: 20, halign: "right" },
      4: { cellWidth: 32, halign: "right" },
      5: { cellWidth: 32, halign: "right" },
    },
  });

  // Cierre: observaciones y firmas, siempre al pie de la última página
  let yC = doc.lastAutoTable.finalY + 4;
  if (yC + altoCierre > PIE_Y) { doc.addPage(); yC = 20; }
  doc.setFontSize(8);
  if (salida.itemsSinCosto > 0) {
    doc.setFont(undefined, "italic");
    doc.text(`Nota: ${salida.itemsSinCosto} producto(s) sin costo cargado en el sistema; no se valorizan en el total.`, L, yC);
    yC += 5;
  }
  if (salida.observaciones) {
    const xo = L + wEtq("Observaciones:");
    doc.setFont(undefined, "bold"); doc.text("Observaciones:", L, yC);
    doc.setFont(undefined, "normal");
    const t = doc.splitTextToSize(salida.observaciones, ANCHO - (xo - L) - 2);
    doc.text(t, xo, yC);
    yC += 4.2 * t.length + 2;
  }
  if (salida.estado === "anulada") {
    doc.setFont(undefined, "bold");
    doc.setTextColor(180, 30, 30);
    doc.text(`DOCUMENTO ANULADO — ${salida.motivoAnulacion || ""}`, L, yC);
    doc.setTextColor(0);
    yC += 6;
  }
  const yFirma = Math.max(yC + 22, PIE_Y - 34);
  const ancho3 = (ANCHO - 12) / 3;
  const firmas = [
    ["Entregado por", salida.usuarioNombre || ""],
    ["Autorizado por", salida.autorizadoPor || ""],
    [salida.tipo === "obsequio" ? "Recibido por (nombre, C.I. y firma)" : "Recibido por (nombre y firma)", salida.destinatario || ""],
  ];
  firmas.forEach(([etq, nombre], i) => {
    const x = L + i * (ancho3 + 6);
    doc.setDrawColor(0);
    doc.line(x, yFirma, x + ancho3, yFirma);
    doc.setFont(undefined, "bold"); doc.setFontSize(8);
    doc.text(etq, x + ancho3 / 2, yFirma + 4, { align: "center", maxWidth: ancho3 });
    doc.setFont(undefined, "normal");
    if (nombre) doc.text(doc.splitTextToSize(nombre, ancho3)[0], x + ancho3 / 2, yFirma + 8, { align: "center" });
  });

  // Marca de agua si está anulada y pie en todas las páginas
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    if (salida.estado === "anulada") {
      doc.setTextColor(215, 215, 215);
      doc.setFont(undefined, "bold");
      doc.setFontSize(80);
      doc.text("ANULADO", 105, 160, { align: "center", angle: 35 });
      doc.setTextColor(0);
    }
    doc.setFont(undefined, "normal");
    doc.setFontSize(7);
    doc.setTextColor(110, 103, 96);
    doc.text("Documento interno para el legajo administrativo. No es una factura ni tiene validez fiscal.", L, 291);
    doc.text(`${salida.codigoSalida} · Página ${i} de ${total}`, R, 291, { align: "right" });
    doc.setTextColor(0);
  }
  doc.save(`salida-${salida.codigoSalida}.pdf`);
}

function SalidaProductosForm({ depositos, usuarioNombre, onCancel, onCrear }) {
  const productosTodos = useColeccionSimple("productos");
  const productos = productosTodos.filter((p) => p.activo !== false);
  const [tipo, setTipo] = useState("obsequio");
  const [depositoId, setDepositoId] = useState("");
  const [destinatario, setDestinatario] = useState("");
  const [destinatarioDocumento, setDestinatarioDocumento] = useState("");
  const [motivo, setMotivo] = useState("");
  const [autorizadoPor, setAutorizadoPor] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [items, setItems] = useState([{ productoId: "", cantidad: "1" }]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const stockEn = (productoId) => {
    const p = productos.find((x) => x.id === productoId);
    return p && depositoId ? (p.stockPorDeposito || {})[depositoId] || 0 : null;
  };
  const cambiarItem = (i, campo, valor) => setItems((arr) => arr.map((it, idx) => (idx === i ? { ...it, [campo]: valor } : it)));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!depositoId) return setError("Elegí el depósito de salida.");
    if (tipo === "obsequio" && !destinatario.trim()) return setError("Ingresá a quién se entrega el obsequio.");
    if (motivo.trim().length < 3) return setError("Ingresá el motivo o justificación de la salida.");
    if (!autorizadoPor.trim()) return setError("Ingresá quién autoriza la salida.");
    const validos = items.filter((it) => it.productoId && Number(it.cantidad) > 0);
    if (validos.length === 0) return setError("Agregá al menos un producto con cantidad mayor a 0.");
    if (validos.some((it) => !Number.isInteger(Number(it.cantidad)))) return setError("Las cantidades deben ser números enteros.");
    setSaving(true);
    try {
      await onCrear({
        tipo, depositoId,
        destinatario: destinatario.trim(), destinatarioDocumento: destinatarioDocumento.trim(),
        motivo: motivo.trim(), autorizadoPor: autorizadoPor.trim(), observaciones: observaciones.trim(),
        items: validos.map((it) => ({ productoId: it.productoId, cantidad: Number(it.cantidad) })),
      });
    } catch (err) {
      console.error(err);
      setError(err.message || "No se pudo registrar la salida.");
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Nueva salida de mercadería</h1>
          <p>Descuenta el stock del depósito y genera el documento A4 para el legajo administrativo.</p>
        </div>
      </div>
      <form onSubmit={handleSubmit}>
        {error ? <div className="form-error">{error}</div> : null}
        <div className="card">
          <div className="card-body">
            <div className="form-grid-2">
              <div className="field">
                <label>Tipo de salida</label>
                <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
                  {Object.entries(TIPOS_SALIDA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Depósito de salida</label>
                <select value={depositoId} onChange={(e) => setDepositoId(e.target.value)}>
                  <option value="">— Elegir —</option>
                  {depositos.filter((d) => d.activo !== false).map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                </select>
              </div>
              <div className="field">
                <label>{tipo === "obsequio" ? "Entregado a (nombre)" : "Destino (opcional)"}</label>
                <input value={destinatario} onChange={(e) => setDestinatario(e.target.value)}
                  placeholder={tipo === "obsequio" ? "Ej: cliente, proveedor, influencer..." : "Ej: exhibidor del salón de ventas"} />
              </div>
              <div className="field">
                <label>C.I. / RUC (opcional)</label>
                <input value={destinatarioDocumento} onChange={(e) => setDestinatarioDocumento(e.target.value)} />
              </div>
              <div className="field">
                <label>Autorizado por</label>
                <input value={autorizadoPor} onChange={(e) => setAutorizadoPor(e.target.value)} placeholder="Nombre de quien autoriza" />
              </div>
              <div className="field">
                <label>Registrado por</label>
                <input value={usuarioNombre || ""} disabled />
              </div>
            </div>
            <div className="field">
              <label>Motivo / justificación</label>
              <input value={motivo} onChange={(e) => setMotivo(e.target.value)}
                placeholder={tipo === "obsequio" ? "Ej: obsequio por compra mayorista, cortesía comercial..." : "Ej: probador para exhibición en el salón de ventas"} />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>Observaciones (opcional)</label>
              <input value={observaciones} onChange={(e) => setObservaciones(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header"><h3>Productos</h3></div>
          <div className="card-body">
            {items.map((it, i) => (
              <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 12 }}>
                <div style={{ flex: 1 }}>
                  <ProductoPicker productos={productos} value={it.productoId} onChange={(id) => cambiarItem(i, "productoId", id)} />
                  {it.productoId && depositoId ? (
                    <p style={{ fontSize: 11.5, color: "var(--color-text-soft)", margin: "4px 0 0" }}>Stock actual en el depósito: {stockEn(it.productoId)}</p>
                  ) : null}
                </div>
                <input type="number" min="1" step="1" placeholder="Cantidad" style={{ width: 110 }}
                  value={it.cantidad} onChange={(e) => cambiarItem(i, "cantidad", e.target.value)} />
                <button type="button" className="icon-btn" disabled={items.length === 1}
                  onClick={() => setItems((arr) => arr.filter((_, idx) => idx !== i))}>Quitar</button>
              </div>
            ))}
            <button type="button" className="btn btn-secondary" style={{ width: "auto" }}
              onClick={() => setItems((arr) => [...arr, { productoId: "", cantidad: "1" }])}>+ Agregar producto</button>
          </div>
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={onCancel}>Cancelar</button>
          <button type="submit" className="btn btn-primary" style={{ width: "auto" }} disabled={saving}>
            {saving ? "Registrando..." : "Registrar salida"}
          </button>
        </div>
      </form>
    </div>
  );
}

function SalidasProductosPage({ currentUid, currentUserName, role }) {
  const depositos = useColeccionSimple("depositos");
  const [salidas, setSalidas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creando, setCreando] = useState(false);
  const [verDetalle, setVerDetalle] = useState(null);
  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [motivoAnul, setMotivoAnul] = useState("");
  const [errorAnul, setErrorAnul] = useState("");
  const [anulando, setAnulando] = useState(false);
  const [toast, setToast] = useState("");
  const puedeAnular = hasActionAccess(role, "stock.anular_salida");

  useEffect(() => {
    const unsub = db.collection("salidasProductos").orderBy("fecha", "desc").limit(500).onSnapshot(
      (snap) => { setSalidas(snap.docs.map((d) => ({ id: d.id, ...d.data() }))); setLoading(false); },
      (err) => { console.error(err); setLoading(false); }
    );
    return () => unsub();
  }, []);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(""), 3000); };
  const nombreDeposito = (id) => (depositos.find((d) => d.id === id) || {}).nombre || "—";
  const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const terminos = norm(busqueda).split(/\s+/).filter(Boolean);

  const filtradas = salidas.filter((s) => {
    if (filtroTipo && s.tipo !== filtroTipo) return false;
    if (filtroEstado && s.estado !== filtroEstado) return false;
    if (terminos.length === 0) return true;
    const pajar = norm([s.codigoSalida, s.destinatario, s.motivo, s.autorizadoPor, (s.items || []).map((it) => it.nombreProducto + " " + it.codigoInterno).join(" ")].join(" "));
    return terminos.every((t) => pajar.includes(t));
  });
  const validas = filtradas.filter((s) => s.estado === "emitida");

  const handleCrear = async (datos) => {
    const s = await crearSalidaProductos({ ...datos, usuarioId: currentUid, usuarioNombre: currentUserName });
    setCreando(false);
    showToast("Salida registrada. El stock ya se actualizó.");
    setVerDetalle({ ...s, fechaLocal: new Date() });
  };

  const imprimir = async (s) => {
    try { await generarSalidaProductosPDF({ salida: s, nombreDeposito: nombreDeposito(s.depositoId) }); }
    catch (err) { console.error(err); showToast("No se pudo generar el PDF."); }
  };

  const confirmarAnulacion = async () => {
    setErrorAnul("");
    if (motivoAnul.trim().length < 3) return setErrorAnul("Escribí el motivo de la anulación.");
    setAnulando(true);
    try {
      await anularSalidaProductos({ salidaId: verDetalle.id, motivo: motivoAnul.trim(), usuarioId: currentUid, usuarioNombre: currentUserName });
      setVerDetalle(null); setMotivoAnul("");
      showToast("Salida anulada. El stock fue repuesto.");
    } catch (err) {
      console.error(err);
      setErrorAnul(err.message || "No se pudo anular.");
    } finally { setAnulando(false); }
  };

  const exportarExcel = () => {
    const filas = [];
    validas.forEach((s) => (s.items || []).forEach((it) => {
      filas.push({
        salida: s.codigoSalida,
        fechaTxt: s.fecha && s.fecha.toDate ? s.fecha.toDate().toLocaleDateString("es-PY") : "",
        tipoTxt: TIPOS_SALIDA[s.tipo] || s.tipo,
        deposito: nombreDeposito(s.depositoId),
        destinatario: s.destinatario || "",
        motivo: s.motivo || "",
        autorizadoPor: s.autorizadoPor || "",
        codigo: it.codigoInterno || "",
        producto: it.nombreProducto,
        cantidad: it.cantidad,
        costoUnitario: it.costoUnitario !== null && it.costoUnitario !== undefined ? it.costoUnitario : "",
        subtotalCosto: it.subtotalCosto !== null && it.subtotalCosto !== undefined ? it.subtotalCosto : "",
      });
    }));
    const columnas = [
      { key: "salida", label: "Salida", tipo: "txt" }, { key: "fechaTxt", label: "Fecha", tipo: "txt" },
      { key: "tipoTxt", label: "Tipo", tipo: "txt" }, { key: "deposito", label: "Depósito", tipo: "txt" },
      { key: "destinatario", label: "Destinatario", tipo: "txt" }, { key: "motivo", label: "Motivo", tipo: "txt" },
      { key: "autorizadoPor", label: "Autorizado por", tipo: "txt" }, { key: "codigo", label: "Código", tipo: "txt" },
      { key: "producto", label: "Producto", tipo: "txt" }, { key: "cantidad", label: "Cantidad", tipo: "num" },
      { key: "costoUnitario", label: "Costo unitario", tipo: "gs" }, { key: "subtotalCosto", label: "Costo total", tipo: "gs" },
    ];
    exportarReporteExcel({
      nombreArchivo: `salidas-mercaderia_${isoLocal(new Date())}`, hoja: "Salidas", columnas, filas,
      totales: { salida: "TOTAL", cantidad: filas.reduce((a, f) => a + f.cantidad, 0), subtotalCosto: filas.reduce((a, f) => a + (f.subtotalCosto || 0), 0) },
    });
  };

  if (creando) {
    return <SalidaProductosForm depositos={depositos} usuarioNombre={currentUserName} onCancel={() => setCreando(false)} onCrear={handleCrear} />;
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Salidas de mercadería</h1>
          <p>Obsequios y probadores que salen del depósito sin venta. Cada salida descuenta stock y genera un documento A4 para el legajo administrativo.</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn btn-secondary" style={{ width: "auto" }} disabled={validas.length === 0} onClick={exportarExcel}>Exportar Excel</button>
          <button className="btn btn-primary" style={{ width: "auto" }} onClick={() => setCreando(true)}>+ Nueva salida</button>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="card-body" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}>
          <div className="field" style={{ marginBottom: 0, flex: "2 1 240px" }}>
            <label>Buscar</label>
            <input type="search" placeholder="Código, destinatario, motivo o producto..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          </div>
          <div className="field" style={{ marginBottom: 0, flex: "1 1 150px" }}>
            <label>Tipo</label>
            <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)}>
              <option value="">Todos</option>
              {Object.entries(TIPOS_SALIDA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0, flex: "1 1 130px" }}>
            <label>Estado</label>
            <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
              <option value="">Todos</option>
              <option value="emitida">Vigentes</option>
              <option value="anulada">Anuladas</option>
            </select>
          </div>
        </div>
        <div className="card-body" style={{ paddingTop: 0, fontSize: 12.5, color: "var(--color-text-soft)" }}>
          {validas.length} salidas vigentes · {nfRep(validas.reduce((a, s) => a + (s.totalUnidades || 0), 0))} unidades · {formatoGs(validas.reduce((a, s) => a + (s.totalCosto || 0), 0))} al costo
        </div>
      </div>

      <div className="card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr><th>Salida</th><th>Fecha</th><th>Tipo</th><th>Destinatario</th><th>Depósito</th><th>Unidades</th><th>Costo total</th><th>Estado</th><th></th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9}>Cargando...</td></tr>
              ) : filtradas.length === 0 ? (
                <tr><td colSpan={9} style={{ color: "var(--color-text-soft)" }}>
                  {salidas.length === 0 ? 'Todavía no hay salidas. Usá "+ Nueva salida" para registrar un obsequio o un probador.' : "Ninguna salida coincide con el filtro."}
                </td></tr>
              ) : filtradas.map((s) => (
                <tr key={s.id}>
                  <td>{s.codigoSalida}</td>
                  <td>{s.fecha && s.fecha.toDate ? s.fecha.toDate().toLocaleString("es-PY") : "—"}</td>
                  <td>{TIPOS_SALIDA[s.tipo] || s.tipo}</td>
                  <td>{s.destinatario || "—"}</td>
                  <td>{nombreDeposito(s.depositoId)}</td>
                  <td>{s.totalUnidades}</td>
                  <td>{formatoGs(s.totalCosto)}</td>
                  <td><span className={"status-pill " + (s.estado === "emitida" ? "active" : "inactive")}>{s.estado === "emitida" ? "Vigente" : "Anulada"}</span></td>
                  <td>
                    <div className="row-actions">
                      <button className="icon-btn" onClick={() => { setVerDetalle(s); setMotivoAnul(""); setErrorAnul(""); }}>Ver</button>
                      <button className="icon-btn" onClick={() => imprimir(s)}>Imprimir A4</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {verDetalle ? (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setVerDetalle(null); }}>
          <div className="modal">
            <div className="modal-header">
              <h3>{verDetalle.codigoSalida} · {TIPOS_SALIDA[verDetalle.tipo] || verDetalle.tipo}</h3>
              <button type="button" className="modal-close" onClick={() => setVerDetalle(null)}>×</button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 13, margin: "0 0 10px", lineHeight: 1.6 }}>
                <strong>Depósito:</strong> {nombreDeposito(verDetalle.depositoId)}<br />
                {verDetalle.destinatario ? <><strong>{verDetalle.tipo === "obsequio" ? "Entregado a:" : "Destino:"}</strong> {verDetalle.destinatario}{verDetalle.destinatarioDocumento ? ` (${verDetalle.destinatarioDocumento})` : ""}<br /></> : null}
                <strong>Motivo:</strong> {verDetalle.motivo}<br />
                <strong>Autorizado por:</strong> {verDetalle.autorizadoPor}<br />
                <strong>Registrado por:</strong> {verDetalle.usuarioNombre || "—"}
                {verDetalle.observaciones ? <><br /><strong>Observaciones:</strong> {verDetalle.observaciones}</> : null}
              </p>
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr><th>Producto</th><th>Cant.</th><th>Costo unit.</th><th>Costo total</th></tr></thead>
                  <tbody>
                    {(verDetalle.items || []).map((it, i) => (
                      <tr key={i}>
                        <td>{it.nombreProducto}</td><td>{it.cantidad}</td>
                        <td>{it.costoUnitario !== null && it.costoUnitario !== undefined ? formatoGs(it.costoUnitario) : "—"}</td>
                        <td>{it.subtotalCosto !== null && it.subtotalCosto !== undefined ? formatoGs(it.subtotalCosto) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p style={{ fontWeight: 600 }}>Total: {verDetalle.totalUnidades} unidades · {formatoGs(verDetalle.totalCosto)} al costo</p>
              {verDetalle.estado === "anulada" ? (
                <p style={{ color: "var(--color-danger)", fontSize: 13 }}>Anulada por {verDetalle.anuladaPorNombre || "—"}: {verDetalle.motivoAnulacion || "sin motivo"}</p>
              ) : puedeAnular && verDetalle.id ? (
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>Anular esta salida (repone el stock)</label>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input value={motivoAnul} onChange={(e) => setMotivoAnul(e.target.value)} placeholder="Motivo de la anulación" />
                    <button type="button" className="btn btn-secondary" style={{ width: "auto" }} disabled={anulando} onClick={confirmarAnulacion}>{anulando ? "Anulando..." : "Anular"}</button>
                  </div>
                  {errorAnul ? <div className="form-error" style={{ marginTop: 8 }}>{errorAnul}</div> : null}
                </div>
              ) : null}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={() => setVerDetalle(null)}>Cerrar</button>
              <button type="button" className="btn btn-primary" style={{ width: "auto" }} onClick={() => imprimir(verDetalle)}>Imprimir A4 (PDF)</button>
            </div>
          </div>
        </div>
      ) : null}
      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Facturación · Devoluciones y notas de crédito internas (v0.25.0)     */
/* Devolución total o parcial de una venta emitida: reingresa stock,    */
/* descuenta saldo a cobrar y/o reintegra dinero, y emite una nota de   */
/* crédito interna (sin validez fiscal) en A4.                          */
/* ------------------------------------------------------------------ */

const METODOS_REINTEGRO = { efectivo: "Efectivo", transferencia: "Transferencia bancaria" };

/**
 * Calcula (función pura) el valor de una devolución sobre una venta.
 * cantidades: { [productoId]: cantidad a devolver }.
 * El valor respeta el descuento proporcional de la venta y nunca supera
 * lo que queda por devolver (total de la venta − ya devuelto).
 */
function calcularDevolucion(v, cantidades) {
  const previos = { ...(v.itemsDevueltos || {}) };
  const pendientes = {};
  Object.entries(cantidades || {}).forEach(([pid, c]) => {
    const n = Math.floor(Number(c) || 0);
    if (n > 0) pendientes[pid] = n;
  });
  if (Object.keys(pendientes).length === 0) return { error: "Elegí al menos una unidad para devolver." };

  const items = [];
  (v.items || []).forEach((it) => {
    const pid = it.productoId;
    let disponible = it.cantidad;
    const consumido = Math.min(previos[pid] || 0, disponible);
    previos[pid] = (previos[pid] || 0) - consumido;
    disponible -= consumido;
    const quiere = pendientes[pid] || 0;
    const toma = Math.min(quiere, disponible);
    pendientes[pid] = quiere - toma;
    if (toma > 0) items.push({ ...it, cantidad: toma, subtotal: toma * (it.precioUnitario || 0) });
  });
  if (Object.values(pendientes).some((x) => x > 0)) return { error: "Una de las cantidades supera lo que se puede devolver de esta venta." };

  const subtotal = items.reduce((a, it) => a + it.subtotal, 0);
  const factor = v.subtotal > 0 ? (v.total || 0) / v.subtotal : 1;
  const yaDevueltoTotal = v.totalDevuelto || 0;
  const maximo = Math.max((v.total || 0) - yaDevueltoTotal, 0);

  const nuevosDevueltos = { ...(v.itemsDevueltos || {}) };
  items.forEach((it) => { nuevosDevueltos[it.productoId] = (nuevosDevueltos[it.productoId] || 0) + it.cantidad; });
  const vendidoPorProducto = {};
  (v.items || []).forEach((it) => { vendidoPorProducto[it.productoId] = (vendidoPorProducto[it.productoId] || 0) + it.cantidad; });
  const devuelveTodo = Object.keys(vendidoPorProducto).every((pid) => (nuevosDevueltos[pid] || 0) >= vendidoPorProducto[pid]);

  let total = subtotal - Math.round(subtotal * (1 - factor));
  if (devuelveTodo || total > maximo) total = maximo; // evita sobrantes por redondeo
  if (!(total > 0)) return { error: "Esta venta no tiene valor pendiente de devolver." };
  const descuento = Math.max(subtotal - total, 0);
  const aplicadoASaldo = Math.min(v.saldoPendiente || 0, total);
  return {
    items, subtotal, descuento, total,
    liquidacionIva: calcularLiquidacionIva(items, descuento),
    aplicadoASaldo,
    reintegro: total - aplicadoASaldo,
    nuevosDevueltos,
  };
}

async function crearDevolucion({ ventaId, cantidades, motivo, depositoId, metodoReintegro, cuentaId, observaciones, usuarioId, usuarioNombre }) {
  if (!motivo || motivo.trim().length < 3) throw new Error("Escribí el motivo de la devolución.");
  if (!depositoId) throw new Error("Elegí el depósito donde reingresa la mercadería.");
  const ventaRef = db.collection("ventas").doc(ventaId);
  const contadorRef = db.collection("contadores").doc("devoluciones");
  const contadorMovRef = db.collection("contadores").doc("movimientosStock");
  const devRef = db.collection("devoluciones").doc();
  let resultado = null;

  await db.runTransaction(async (tx) => {
    const ventaDoc = await tx.get(ventaRef);
    if (!ventaDoc.exists) throw new Error("La venta ya no existe.");
    const v = ventaDoc.data();
    if (v.estado !== "emitida") throw new Error("La venta está anulada: no se puede devolver.");
    const calc = calcularDevolucion(v, cantidades);
    if (calc.error) throw new Error(calc.error);

    const productoIds = Array.from(new Set(calc.items.map((it) => it.productoId)));
    const productoRefs = productoIds.map((id) => db.collection("productos").doc(id));
    const productoDocs = await Promise.all(productoRefs.map((r) => tx.get(r)));
    const clienteRef = v.clienteId && calc.aplicadoASaldo > 0 ? db.collection("clientes").doc(v.clienteId) : null;
    const clienteDoc = clienteRef ? await tx.get(clienteRef) : null;
    const contadorDoc = await tx.get(contadorRef);
    const contadorMovDoc = await tx.get(contadorMovRef);
    const usaBanco = calc.reintegro > 0 && metodoReintegro !== "efectivo" && !!cuentaId;
    const ctxBanco = usaBanco ? await leerContextoBanco(tx, [cuentaId]) : null;

    const siguiente = (contadorDoc.exists ? contadorDoc.data().ultimo || 0 : 0) + 1;
    const codigoDevolucion = "NC-" + String(siguiente).padStart(6, "0");
    let siguienteMov = contadorMovDoc.exists ? contadorMovDoc.data().ultimo || 0 : 0;
    const ahora = firebase.firestore.FieldValue.serverTimestamp();

    // Stock: reingreso por producto
    productoIds.forEach((pid, idx) => {
      const pd = productoDocs[idx];
      if (!pd.exists) return;
      const cant = calc.items.filter((it) => it.productoId === pid).reduce((a, it) => a + it.cantidad, 0);
      const stockPorDeposito = { ...(pd.data().stockPorDeposito || {}) };
      stockPorDeposito[depositoId] = (stockPorDeposito[depositoId] || 0) + cant;
      const stockTotal = Object.values(stockPorDeposito).reduce((a, b) => a + b, 0);
      tx.update(productoRefs[idx], { stockPorDeposito, stockTotal, actualizadoEn: ahora });
      siguienteMov += 1;
      tx.set(db.collection("movimientosStock").doc(), {
        codigoMovimiento: "M-" + String(siguienteMov).padStart(6, "0"),
        tipo: "ingreso",
        productoId: pid,
        depositoOrigenId: null,
        depositoDestinoId: depositoId,
        cantidad: cant,
        motivo: `Devolución ${codigoDevolucion} de venta ${v.codigoVenta}`,
        ventaId,
        codigoVenta: v.codigoVenta,
        devolucionId: devRef.id,
        usuarioId,
        usuarioNombre,
        fecha: ahora,
      });
    });
    tx.set(contadorMovRef, { ultimo: siguienteMov }, { merge: true });

    // Saldo del cliente
    if (clienteRef && clienteDoc.exists) {
      tx.update(clienteRef, {
        saldoPendiente: Math.max((clienteDoc.data().saldoPendiente || 0) - calc.aplicadoASaldo, 0),
        actualizadoEn: ahora,
      });
    }

    // Venta: seguimiento de lo devuelto
    tx.update(ventaRef, {
      itemsDevueltos: calc.nuevosDevueltos,
      totalDevuelto: (v.totalDevuelto || 0) + calc.total,
      saldoPendiente: (v.saldoPendiente || 0) - calc.aplicadoASaldo,
      actualizadoEn: ahora,
    });

    // Dinero reintegrado
    const metodo = calc.reintegro > 0 ? (metodoReintegro || "efectivo") : null;
    let movBancoId = null;
    if (calc.reintegro > 0) {
      if (ctxBanco) {
        const mb = escribirMovBanco(tx, ctxBanco, cuentaId, {
          tipo: "devolucion", signo: -1, monto: calc.reintegro,
          concepto: `Devolución ${codigoDevolucion} · ${v.clienteNombre || "Cliente ocasional"}`,
          origen: "devolucion", origenId: devRef.id, usuarioId, usuarioNombre,
        });
        movBancoId = mb.id;
      }
      tx.set(db.collection("movimientosFinancieros").doc(), {
        tipo: "egreso",
        origen: "devolucion",
        devolucionId: devRef.id,
        codigoDevolucion,
        concepto: `Devolución ${codigoDevolucion} · venta ${v.codigoVenta}`,
        monto: calc.reintegro,
        metodo,
        cuentaBancariaId: usaBanco ? cuentaId : null,
        usuarioId,
        usuarioNombre,
        fecha: ahora,
      });
    }

    const doc = {
      codigoDevolucion,
      ventaId,
      codigoVenta: v.codigoVenta,
      clienteId: v.clienteId || null,
      clienteNombre: v.clienteNombre || "Cliente ocasional",
      clienteDocumento: v.clienteDocumento || null,
      vendedorId: v.vendedorId || null,
      vendedorNombre: v.vendedorNombre || null,
      comisionPct: v.comisionPct || 0,
      depositoId,
      items: calc.items,
      subtotal: calc.subtotal,
      descuento: calc.descuento,
      total: calc.total,
      liquidacionIva: calc.liquidacionIva,
      aplicadoASaldo: calc.aplicadoASaldo,
      reintegro: calc.reintegro,
      metodoReintegro: metodo,
      cuentaBancariaId: usaBanco ? cuentaId : null,
      cuentaBancariaNombre: ctxBanco ? ctxBanco.cuentas[cuentaId].data.nombre : null,
      movimientoBancarioId: movBancoId,
      motivo: motivo.trim(),
      observaciones: observaciones ? observaciones.trim() : null,
      estado: "emitida",
      fiscal: null,
      usuarioId,
      usuarioNombre,
    };
    tx.set(contadorRef, { ultimo: siguiente }, { merge: true });
    tx.set(devRef, { ...doc, fecha: ahora });
    resultado = { id: devRef.id, ...doc };
  });
  return resultado;
}

async function generarNotaCreditoPDF({ dev, nombreDeposito }) {
  let empresa = {};
  let sucursal = {};
  try {
    const cfg = await db.collection("configuracion").doc("general").get();
    if (cfg.exists) empresa = cfg.data();
  } catch (e) { console.warn(e); }
  try {
    const sn = await db.collection("sucursales").get();
    const lista = sn.docs.map((d) => d.data()).filter((s) => s.activo !== false);
    sucursal = lista.find((s) => s.predeterminada) || lista[0] || {};
  } catch (e) { console.warn(e); }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const L = 10, R = 200, ANCHO = R - L, PIE_Y = 287;
  const nf = (v) => Number(v || 0).toLocaleString("es-PY");
  const p2 = (x) => String(x).padStart(2, "0");
  const logoDataUrl = empresa.logoDataUrl || "";
  const wEtq = (etq) => { doc.setFont(undefined, "bold"); return doc.getTextWidth(etq) + 2; };
  const fecha = dev.fecha && dev.fecha.toDate ? dev.fecha.toDate() : (dev.fechaLocal || new Date());
  const fechaTxt = `${p2(fecha.getDate())}/${p2(fecha.getMonth() + 1)}/${fecha.getFullYear()} ${p2(fecha.getHours())}:${p2(fecha.getMinutes())}`;

  doc.setLineWidth(0.3);
  doc.setDrawColor(0);
  doc.rect(L, 10, ANCHO, 6);
  doc.setFont(undefined, "bold");
  doc.setFontSize(8.5);
  doc.text("NOTA DE CRÉDITO INTERNA — DOCUMENTO INTERNO SIN VALIDEZ FISCAL", (L + R) / 2, 14.2, { align: "center" });

  const yEmp = 16, altoEmp = 38, xDiv = 135;
  doc.rect(L, yEmp, ANCHO, altoEmp);
  doc.line(xDiv, yEmp, xDiv, yEmp + altoEmp);
  let y = yEmp + 4;
  if (logoDataUrl) {
    const dims = await obtenerDimensionesImagen(logoDataUrl);
    if (dims && dims.w > 0) {
      let w = 38, h = w * (dims.h / dims.w);
      if (h > 16) { h = 16; w = h * (dims.w / dims.h); }
      doc.addImage(logoDataUrl, /^data:image\/jpe?g/i.test(logoDataUrl) ? "JPEG" : "PNG", L + 3, y, w, h);
      y += h + 3;
    }
  }
  doc.setFont(undefined, "bold");
  doc.setFontSize(10);
  doc.text(empresa.empresaNombre || "", L + 3, y + 1);
  y += 5;
  doc.setFontSize(8);
  const lineaEmpresa = (etq, val) => {
    if (!val) return;
    const t = doc.splitTextToSize(val, xDiv - L - 8 - wEtq(etq));
    const x = L + 3 + wEtq(etq);
    doc.setFont(undefined, "bold"); doc.text(etq, L + 3, y);
    doc.setFont(undefined, "normal"); doc.text(t, x, y);
    y += 3.6 * t.length;
  };
  lineaEmpresa("Dirección:", sucursal.direccion || empresa.empresaDireccion);
  lineaEmpresa("Ciudad:", empresa.empresaCiudad);
  lineaEmpresa("Teléfono:", empresa.empresaTelefono);

  doc.setFontSize(8.5);
  if (empresa.empresaRuc) {
    doc.setFont(undefined, "bold"); doc.text("RUC:", xDiv + 4, yEmp + 6);
    doc.setFont(undefined, "normal"); doc.text(String(empresa.empresaRuc), xDiv + 14, yEmp + 6);
  }
  doc.setFont(undefined, "bold");
  doc.setFontSize(11.5);
  doc.text("NOTA DE CRÉDITO", xDiv + 4, yEmp + 19);
  doc.setFontSize(10);
  doc.text("INTERNA", xDiv + 4, yEmp + 26);
  doc.setFontSize(12);
  doc.text(dev.codigoDevolucion, xDiv + 4, yEmp + 34);

  const yDat = yEmp + altoEmp + 1.5;
  let yc = yDat + 5;
  doc.setFontSize(8.5);
  const bloque = [];
  const linea = (etq, val) => {
    if (val === null || val === undefined || val === "") return;
    bloque.push({ etq, lines: doc.splitTextToSize(String(val), ANCHO - 10 - wEtq(etq)) });
  };
  doc.setFont(undefined, "bold");
  linea("Fecha:", fechaTxt);
  linea("Venta de origen:", dev.codigoVenta);
  linea("Cliente:", dev.clienteNombre + (dev.clienteDocumento ? ` (${dev.clienteDocumento})` : ""));
  linea("Motivo de la devolución:", dev.motivo);
  linea("Mercadería reingresada a:", nombreDeposito);
  const formaTxt = (dev.aplicadoASaldo > 0 ? `${nf(dev.aplicadoASaldo)} Gs. aplicado al saldo pendiente de la venta` : "")
    + (dev.aplicadoASaldo > 0 && dev.reintegro > 0 ? "; " : "")
    + (dev.reintegro > 0 ? `${nf(dev.reintegro)} Gs. reintegrado por ${(METODOS_REINTEGRO[dev.metodoReintegro] || "efectivo").toLowerCase()}${dev.cuentaBancariaNombre ? ` (${dev.cuentaBancariaNombre})` : ""}` : "");
  linea("Forma de acreditación:", formaTxt);
  linea("Registrado por:", dev.usuarioNombre);
  const altoDat = 4 + bloque.reduce((a, b) => a + 4.2 * b.lines.length, 0) + 2;
  doc.rect(L, yDat, ANCHO, altoDat);
  bloque.forEach((b) => {
    const x = L + 3 + wEtq(b.etq);
    doc.setFont(undefined, "bold"); doc.text(b.etq, L + 3, yc);
    doc.setFont(undefined, "normal"); doc.text(b.lines, x, yc);
    yc += 4.2 * b.lines.length;
  });

  const filas = (dev.items || []).map((it, i) => [
    String(i + 1), it.codigoInterno || "", it.nombreProducto || "",
    nf(it.cantidad), nf(it.precioUnitario), nf(it.subtotal),
  ]);
  const li = dev.liquidacionIva || {};
  const foot = [["", "", "Subtotal", "", "", nf(dev.subtotal)]];
  if (dev.descuento > 0) foot.push(["", "", "Descuento proporcional de la venta", "", "", "-" + nf(dev.descuento)]);
  foot.push(["", "", "TOTAL ACREDITADO", "", "", nf(dev.total)]);
  doc.autoTable({
    startY: yDat + altoDat + 3,
    head: [["N°", "Código", "Descripción", "Cantidad", "Precio unit. (Gs.)", "Subtotal (Gs.)"]],
    body: filas,
    foot,
    showFoot: "lastPage",
    theme: "grid",
    margin: { left: L, right: 210 - R, bottom: 297 - PIE_Y + 4 },
    styles: { fontSize: 8, cellPadding: 1.6, lineColor: [0, 0, 0], lineWidth: 0.2, textColor: 0, valign: "middle" },
    headStyles: { fillColor: [235, 235, 235], textColor: 0, halign: "center", fontStyle: "bold" },
    footStyles: { fillColor: [245, 245, 245], textColor: 0, fontStyle: "bold" },
    columnStyles: {
      0: { cellWidth: 10, halign: "center" },
      1: { cellWidth: 24 },
      3: { cellWidth: 20, halign: "right" },
      4: { cellWidth: 32, halign: "right" },
      5: { cellWidth: 32, halign: "right" },
    },
    didParseCell: (d) => { if (d.section === "foot" && d.column.index === 5) d.cell.styles.halign = "right"; },
  });

  let yC = doc.lastAutoTable.finalY + 4;
  const altoCierre = 70;
  if (yC + altoCierre > PIE_Y) { doc.addPage(); yC = 20; }
  doc.setFontSize(8);
  doc.setFont(undefined, "normal");
  doc.text(`IVA incluido — Exenta: ${nf(li.exenta)} · Gravada 5%: ${nf(li.gravada5)} (IVA ${nf(li.iva5)}) · Gravada 10%: ${nf(li.gravada10)} (IVA ${nf(li.iva10)}) · Total IVA: ${nf(li.totalIva)}${li.sinIva > 0 ? ` · Sin IVA (revendedor): ${nf(li.sinIva)}` : ""}`, L, yC);
  yC += 5;
  if (dev.observaciones) {
    const xo = L + wEtq("Observaciones:");
    doc.setFont(undefined, "bold"); doc.text("Observaciones:", L, yC);
    doc.setFont(undefined, "normal");
    const t = doc.splitTextToSize(dev.observaciones, ANCHO - (xo - L) - 2);
    doc.text(t, xo, yC);
    yC += 4.2 * t.length + 2;
  }
  const yFirma = Math.max(yC + 22, PIE_Y - 34);
  const ancho2 = (ANCHO - 12) / 2;
  [["Registrado por", dev.usuarioNombre || ""], ["Cliente (nombre, C.I. y firma)", dev.clienteNombre || ""]].forEach(([etq, nombre], i) => {
    const x = L + i * (ancho2 + 12);
    doc.line(x, yFirma, x + ancho2, yFirma);
    doc.setFont(undefined, "bold"); doc.setFontSize(8);
    doc.text(etq, x + ancho2 / 2, yFirma + 4, { align: "center", maxWidth: ancho2 });
    doc.setFont(undefined, "normal");
    if (nombre) doc.text(doc.splitTextToSize(nombre, ancho2)[0], x + ancho2 / 2, yFirma + 8, { align: "center" });
  });

  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont(undefined, "normal");
    doc.setFontSize(7);
    doc.setTextColor(110, 103, 96);
    doc.text("Documento interno. No es una nota de crédito fiscal ni tiene validez ante la SET.", L, 291);
    doc.text(`${dev.codigoDevolucion} · Página ${i} de ${total}`, R, 291, { align: "right" });
    doc.setTextColor(0);
  }
  doc.save(`nota-credito-${dev.codigoDevolucion}.pdf`);
}

function DevolucionForm({ depositos, onCancel, onCrear }) {
  const [ventas, setVentas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  const [venta, setVenta] = useState(null);
  const [cantidades, setCantidades] = useState({});
  const [depositoId, setDepositoId] = useState("");
  const [motivo, setMotivo] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [metodo, setMetodo] = useState("efectivo");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const selCuenta = useSeleccionCuentaBancaria(metodo);

  useEffect(() => {
    const unsub = db.collection("ventas").orderBy("fecha", "desc").limit(300).onSnapshot(
      (snap) => { setVentas(snap.docs.map((d) => ({ id: d.id, ...d.data() }))); setCargando(false); },
      (err) => { console.error(err); setCargando(false); }
    );
    return () => unsub();
  }, []);

  const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const terminos = norm(busqueda).split(/\s+/).filter(Boolean);
  const candidatas = ventas.filter((v) => {
    if (v.estado !== "emitida") return false;
    if ((v.totalDevuelto || 0) >= (v.total || 0)) return false;
    if (terminos.length === 0) return true;
    const pajar = norm([v.codigoVenta, v.clienteNombre, v.clienteDocumento, (v.items || []).map((it) => it.nombreProducto).join(" ")].join(" "));
    return terminos.every((t) => pajar.includes(t));
  }).slice(0, 30);

  const elegir = (v) => {
    setVenta(v); setCantidades({}); setDepositoId(v.depositoId || ""); setError(""); setMetodo("efectivo");
  };

  const vendidoDe = (pid) => (venta.items || []).filter((it) => it.productoId === pid).reduce((a, it) => a + it.cantidad, 0);
  const devueltoDe = (pid) => (venta.itemsDevueltos || {})[pid] || 0;
  const productosVenta = venta ? Array.from(new Set((venta.items || []).map((it) => it.productoId))) : [];
  const nombreDe = (pid) => ((venta.items || []).find((it) => it.productoId === pid) || {}).nombreProducto;

  const calc = venta ? calcularDevolucion(venta, cantidades) : null;
  const hayCalc = calc && !calc.error;

  const setCant = (pid, valor) => {
    const max = vendidoDe(pid) - devueltoDe(pid);
    const n = Math.max(0, Math.min(Math.floor(Number(valor) || 0), max));
    setCantidades((c) => ({ ...c, [pid]: n }));
  };

  const confirmar = async (e) => {
    e.preventDefault();
    setError("");
    if (!hayCalc) return setError(calc ? calc.error : "Elegí una venta.");
    if (motivo.trim().length < 3) return setError("Escribí el motivo de la devolución.");
    if (!depositoId) return setError("Elegí el depósito de reingreso.");
    if (hayCalc && calc.reintegro > 0 && metodo !== "efectivo" && !selCuenta.cuentaId) {
      return setError("Elegí la cuenta bancaria desde la que se reintegra, o cambiá a efectivo.");
    }
    setSaving(true);
    try {
      await onCrear({
        ventaId: venta.id, cantidades, motivo, depositoId, observaciones,
        metodoReintegro: calc.reintegro > 0 ? metodo : null,
        cuentaId: calc.reintegro > 0 && metodo !== "efectivo" ? selCuenta.cuentaId : null,
      });
    } catch (err) {
      console.error(err);
      setError(err.message || "No se pudo registrar la devolución.");
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Nueva devolución</h1>
          <p>Elegí la venta, los productos que vuelven y cómo se acredita. Se emite una nota de crédito interna.</p>
        </div>
      </div>

      {!venta ? (
        <div className="card">
          <div className="card-body">
            <div className="field">
              <label>Buscar la venta (código, cliente, documento o producto)</label>
              <input type="search" autoFocus value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Ej.: V-000123 o nombre del cliente" />
            </div>
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Venta</th><th>Fecha</th><th>Cliente</th><th>Total</th><th>Ya devuelto</th><th></th></tr></thead>
                <tbody>
                  {cargando ? <tr><td colSpan={6}>Cargando...</td></tr>
                    : candidatas.length === 0 ? <tr><td colSpan={6} style={{ color: "var(--color-text-soft)" }}>No hay ventas que coincidan (solo se muestran las últimas 300 ventas vigentes).</td></tr>
                    : candidatas.map((v) => (
                      <tr key={v.id}>
                        <td>{v.codigoVenta}</td>
                        <td>{v.fecha && v.fecha.toDate ? v.fecha.toDate().toLocaleDateString("es-PY") : "—"}</td>
                        <td>{v.clienteNombre || "Cliente ocasional"}</td>
                        <td>{formatoGs(v.total)}</td>
                        <td>{v.totalDevuelto ? formatoGs(v.totalDevuelto) : "—"}</td>
                        <td><button type="button" className="icon-btn" onClick={() => elegir(v)}>Elegir</button></td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <div style={{ marginTop: 12 }}>
              <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={onCancel}>Cancelar</button>
            </div>
          </div>
        </div>
      ) : (
        <form onSubmit={confirmar}>
          <div className="card" style={{ marginBottom: 12 }}>
            <div className="card-body">
              <p style={{ margin: "0 0 10px", fontSize: 13.5, lineHeight: 1.6 }}>
                <strong>{venta.codigoVenta}</strong> · {venta.clienteNombre || "Cliente ocasional"} · Total {formatoGs(venta.total)}
                {venta.saldoPendiente > 0 ? <> · <strong>Saldo pendiente: {formatoGs(venta.saldoPendiente)}</strong></> : null}
                {" "}<button type="button" className="icon-btn" onClick={() => setVenta(null)}>Cambiar venta</button>
              </p>
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr><th>Producto</th><th>Vendido</th><th>Ya devuelto</th><th>Devolver ahora</th></tr></thead>
                  <tbody>
                    {productosVenta.map((pid) => {
                      const max = vendidoDe(pid) - devueltoDe(pid);
                      return (
                        <tr key={pid}>
                          <td style={{ whiteSpace: "normal" }}>{nombreDe(pid)}</td>
                          <td>{vendidoDe(pid)}</td>
                          <td>{devueltoDe(pid)}</td>
                          <td>
                            {max > 0 ? (
                              <input type="number" min="0" max={max} step="1" style={{ width: 90 }}
                                value={cantidades[pid] || ""} placeholder="0" onChange={(e) => setCant(pid, e.target.value)} />
                            ) : <span style={{ color: "var(--color-text-soft)" }}>Devuelto por completo</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="card" style={{ marginBottom: 12 }}>
            <div className="card-body">
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <div className="field" style={{ flex: "2 1 260px" }}>
                  <label>Motivo de la devolución</label>
                  <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej.: producto con defecto, cambio de opinión" />
                </div>
                <div className="field" style={{ flex: "1 1 200px" }}>
                  <label>Reingresa al depósito</label>
                  <select value={depositoId} onChange={(e) => setDepositoId(e.target.value)}>
                    <option value="">Elegir...</option>
                    {depositos.filter((d) => d.activo !== false).map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                  </select>
                </div>
              </div>
              <div className="field">
                <label>Observaciones (opcional)</label>
                <input value={observaciones} onChange={(e) => setObservaciones(e.target.value)} />
              </div>

              {calc && calc.error ? (
                <p style={{ fontSize: 13, color: "var(--color-text-soft)", margin: 0 }}>{Object.values(cantidades).some((x) => x > 0) ? calc.error : "Indicá cuántas unidades vuelven."}</p>
              ) : hayCalc ? (
                <div style={{ fontSize: 13.5, lineHeight: 1.7 }}>
                  <div><strong>Valor a acreditar: {formatoGs(calc.total)}</strong>{calc.descuento > 0 ? ` (incluye el descuento proporcional de la venta: −${formatoGs(calc.descuento)})` : ""}</div>
                  {calc.aplicadoASaldo > 0 ? <div>Se descuenta {formatoGs(calc.aplicadoASaldo)} del saldo pendiente de la venta.</div> : null}
                  {calc.reintegro > 0 ? (
                    <div style={{ marginTop: 8 }}>
                      <div>Se reintegra al cliente: <strong>{formatoGs(calc.reintegro)}</strong></div>
                      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 8 }}>
                        <div className="field" style={{ flex: "1 1 200px" }}>
                          <label>Forma de reintegro</label>
                          <select value={metodo} onChange={(e) => setMetodo(e.target.value)}>
                            {Object.entries(METODOS_REINTEGRO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                          </select>
                        </div>
                        <div style={{ flex: "1 1 240px" }}>
                          <SelectorCuentaBancaria metodo={metodo} sel={selCuenta} etiqueta="Cuenta desde la que se reintegra" />
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
              {error ? <div className="form-error" style={{ marginTop: 10 }}>{error}</div> : null}
            </div>
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={onCancel}>Cancelar</button>
            <button type="submit" className="btn btn-primary" style={{ width: "auto" }} disabled={saving || !hayCalc}>
              {saving ? "Registrando..." : "Registrar devolución"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function DevolucionesPage({ currentUid, currentUserName, role }) {
  const depositos = useColeccionSimple("depositos");
  const [devs, setDevs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creando, setCreando] = useState(false);
  const [verDetalle, setVerDetalle] = useState(null);
  const [busqueda, setBusqueda] = useState("");
  const [toast, setToast] = useState("");
  const puedeDevolver = hasActionAccess(role, "pos.devolver");

  useEffect(() => {
    const unsub = db.collection("devoluciones").orderBy("fecha", "desc").limit(500).onSnapshot(
      (snap) => { setDevs(snap.docs.map((d) => ({ id: d.id, ...d.data() }))); setLoading(false); },
      (err) => { console.error(err); setLoading(false); }
    );
    return () => unsub();
  }, []);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(""), 3500); };
  const nombreDeposito = (id) => (depositos.find((d) => d.id === id) || {}).nombre || "—";
  const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const terminos = norm(busqueda).split(/\s+/).filter(Boolean);
  const filtradas = devs.filter((d) => {
    if (terminos.length === 0) return true;
    const pajar = norm([d.codigoDevolucion, d.codigoVenta, d.clienteNombre, d.motivo, (d.items || []).map((it) => it.nombreProducto).join(" ")].join(" "));
    return terminos.every((t) => pajar.includes(t));
  });

  const imprimir = async (d) => {
    try { await generarNotaCreditoPDF({ dev: d, nombreDeposito: nombreDeposito(d.depositoId) }); }
    catch (err) { console.error(err); showToast("No se pudo generar el PDF."); }
  };

  const handleCrear = async (datos) => {
    const d = await crearDevolucion({ ...datos, usuarioId: currentUid, usuarioNombre: currentUserName });
    setCreando(false);
    showToast("Devolución registrada. El stock ya se actualizó.");
    setVerDetalle({ ...d, fechaLocal: new Date() });
  };

  if (creando) return <DevolucionForm depositos={depositos} onCancel={() => setCreando(false)} onCrear={handleCrear} />;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Devoluciones</h1>
          <p>Notas de crédito internas por mercadería devuelta. Reingresan stock y acreditan al cliente (saldo o reintegro). No tienen validez fiscal.</p>
        </div>
        {puedeDevolver ? <button className="btn btn-primary" style={{ width: "auto" }} onClick={() => setCreando(true)}>+ Nueva devolución</button> : null}
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="card-body">
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Buscar</label>
            <input type="search" placeholder="Nota de crédito, venta, cliente, motivo o producto..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          </div>
        </div>
        <div className="card-body" style={{ paddingTop: 0, fontSize: 12.5, color: "var(--color-text-soft)" }}>
          {filtradas.length} notas de crédito · {formatoGs(filtradas.reduce((a, d) => a + (d.total || 0), 0))} acreditados
        </div>
      </div>

      <div className="card">
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Nota de crédito</th><th>Fecha</th><th>Venta</th><th>Cliente</th><th>Motivo</th><th>Total</th><th></th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={7}>Cargando...</td></tr>
                : filtradas.length === 0 ? <tr><td colSpan={7} style={{ color: "var(--color-text-soft)" }}>{devs.length === 0 ? "Todavía no hay devoluciones." : "Ninguna devolución coincide con la búsqueda."}</td></tr>
                : filtradas.map((d) => (
                  <tr key={d.id}>
                    <td>{d.codigoDevolucion}</td>
                    <td>{d.fecha && d.fecha.toDate ? d.fecha.toDate().toLocaleString("es-PY") : "—"}</td>
                    <td>{d.codigoVenta}</td>
                    <td>{d.clienteNombre}</td>
                    <td style={{ whiteSpace: "normal", minWidth: 160 }}>{d.motivo}</td>
                    <td>{formatoGs(d.total)}</td>
                    <td>
                      <div className="row-actions">
                        <button className="icon-btn" onClick={() => setVerDetalle(d)}>Ver</button>
                        <button className="icon-btn" onClick={() => imprimir(d)}>Imprimir A4</button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      {verDetalle ? (
        <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setVerDetalle(null); }}>
          <div className="modal">
            <div className="modal-header">
              <h3>{verDetalle.codigoDevolucion} · venta {verDetalle.codigoVenta}</h3>
              <button type="button" className="modal-close" onClick={() => setVerDetalle(null)}>×</button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: 13, margin: "0 0 10px", lineHeight: 1.6 }}>
                <strong>Cliente:</strong> {verDetalle.clienteNombre}<br />
                <strong>Motivo:</strong> {verDetalle.motivo}<br />
                <strong>Reingresó a:</strong> {nombreDeposito(verDetalle.depositoId)}<br />
                {verDetalle.aplicadoASaldo > 0 ? <><strong>Aplicado al saldo:</strong> {formatoGs(verDetalle.aplicadoASaldo)}<br /></> : null}
                {verDetalle.reintegro > 0 ? <><strong>Reintegrado:</strong> {formatoGs(verDetalle.reintegro)} ({METODOS_REINTEGRO[verDetalle.metodoReintegro] || "Efectivo"}{verDetalle.cuentaBancariaNombre ? ` · ${verDetalle.cuentaBancariaNombre}` : ""})<br /></> : null}
                <strong>Registrado por:</strong> {verDetalle.usuarioNombre || "—"}
              </p>
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr><th>Producto</th><th>Cant.</th><th>Precio</th><th>Subtotal</th></tr></thead>
                  <tbody>
                    {(verDetalle.items || []).map((it, i) => (
                      <tr key={i}><td style={{ whiteSpace: "normal" }}>{it.nombreProducto}</td><td>{it.cantidad}</td><td>{formatoGs(it.precioUnitario)}</td><td>{formatoGs(it.subtotal)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p style={{ fontWeight: 600 }}>Total acreditado: {formatoGs(verDetalle.total)}</p>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={() => setVerDetalle(null)}>Cerrar</button>
              <button type="button" className="btn btn-primary" style={{ width: "auto" }} onClick={() => imprimir(verDetalle)}>Imprimir A4 (PDF)</button>
            </div>
          </div>
        </div>
      ) : null}
      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Finanzas · Bancos (v0.19.0)                                          */
/* Cuentas bancarias, movimientos (depósitos, retiros, transferencias,  */
/* cobros y pagos acreditados/debitados) y conciliación.                */
/* ------------------------------------------------------------------ */

const TIPOS_CUENTA_BANCARIA = { corriente: "Cuenta corriente", ahorro: "Caja de ahorro", otra: "Otra" };
const TIPOS_MOV_BANCARIO = {
  deposito: "Depósito",
  retiro: "Retiro / débito",
  transferencia_entrada: "Transferencia recibida",
  transferencia_salida: "Transferencia enviada",
  cobro: "Cobro de cliente",
  pago: "Pago a proveedor",
  anulacion_cobro: "Anulación de cobro",
  anulacion_pago: "Anulación de pago",
  devolucion: "Devolución a cliente",
};

function useCuentasBancarias() {
  const [cuentas, setCuentas] = useState([]);
  useEffect(() => {
    const unsub = db.collection("cuentasBancarias").orderBy("codigo").onSnapshot(
      (snap) => setCuentas(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error(err)
    );
    return () => unsub();
  }, []);
  return cuentas;
}

/**
 * Lee (dentro de una transacción) las cuentas bancarias indicadas y el
 * contador de movimientos. Debe llamarse ANTES de cualquier escritura.
 */
async function leerContextoBanco(tx, cuentaIds, opciones) {
  const contadorRef = db.collection("contadores").doc("movimientosBancarios");
  const contadorDoc = await tx.get(contadorRef);
  const cuentas = {};
  for (const id of cuentaIds) {
    const ref = db.collection("cuentasBancarias").doc(id);
    const doc = await tx.get(ref);
    if (!doc.exists) throw new Error("La cuenta bancaria ya no existe.");
    if (doc.data().activo === false && !(opciones && opciones.permitirInactivas)) throw new Error(`La cuenta ${doc.data().nombre} está inactiva.`);
    cuentas[id] = { ref, data: doc.data(), saldo: doc.data().saldo || 0 };
  }
  return { contadorRef, ultimo: contadorDoc.exists ? contadorDoc.data().ultimo || 0 : 0, cuentas };
}

/** Escribe un movimiento bancario y actualiza el saldo de la cuenta (solo escrituras). */
function escribirMovBanco(tx, ctx, cuentaId, d) {
  const c = ctx.cuentas[cuentaId];
  ctx.ultimo += 1;
  const codigoMov = "MB-" + String(ctx.ultimo).padStart(6, "0");
  const movRef = db.collection("movimientosBancarios").doc();
  c.saldo += d.signo * d.monto;
  tx.update(c.ref, { saldo: c.saldo, actualizadoEn: firebase.firestore.FieldValue.serverTimestamp() });
  tx.set(movRef, {
    codigoMov,
    cuentaId,
    cuentaNombre: c.data.nombre,
    tipo: d.tipo,
    signo: d.signo,
    monto: d.monto,
    concepto: d.concepto,
    referencia: d.referencia || null,
    origen: d.origen || "manual",
    origenId: d.origenId || null,
    transferenciaId: d.transferenciaId || null,
    fechaMov: d.fechaMov || firebase.firestore.Timestamp.now(),
    conciliado: false,
    usuarioId: d.usuarioId,
    usuarioNombre: d.usuarioNombre,
    fecha: firebase.firestore.FieldValue.serverTimestamp(),
  });
  tx.set(ctx.contadorRef, { ultimo: ctx.ultimo }, { merge: true });
  return { id: movRef.id, codigoMov };
}

const fechaMovDesdeIso = (iso) => firebase.firestore.Timestamp.fromDate(new Date(iso + "T12:00:00"));

async function crearCuentaBancaria({ banco, nombre, numeroCuenta, titular, tipo, saldoInicial }) {
  const contadorRef = db.collection("contadores").doc("cuentasBancarias");
  const cuentaRef = db.collection("cuentasBancarias").doc();
  await db.runTransaction(async (tx) => {
    const cd = await tx.get(contadorRef);
    const siguiente = (cd.exists ? cd.data().ultimo || 0 : 0) + 1;
    tx.set(contadorRef, { ultimo: siguiente }, { merge: true });
    tx.set(cuentaRef, {
      codigo: "CTA-" + String(siguiente).padStart(3, "0"),
      banco, nombre,
      numeroCuenta: numeroCuenta || null,
      titular: titular || null,
      tipo,
      saldoInicial,
      saldo: saldoInicial,
      activo: true,
      creadoEn: firebase.firestore.FieldValue.serverTimestamp(),
    });
  });
}

async function registrarMovimientoBancarioManual({ cuentaId, tipo, monto, fecha, concepto, referencia, usuarioId, usuarioNombre }) {
  if (!(monto > 0)) throw new Error("El monto debe ser mayor a 0.");
  await db.runTransaction(async (tx) => {
    const ctx = await leerContextoBanco(tx, [cuentaId]);
    escribirMovBanco(tx, ctx, cuentaId, {
      tipo, signo: tipo === "deposito" ? 1 : -1, monto, concepto, referencia,
      fechaMov: fechaMovDesdeIso(fecha), usuarioId, usuarioNombre,
    });
  });
}

async function registrarTransferenciaBancaria({ origenId, destinoId, monto, fecha, concepto, referencia, usuarioId, usuarioNombre }) {
  if (!(monto > 0)) throw new Error("El monto debe ser mayor a 0.");
  if (!origenId || !destinoId || origenId === destinoId) throw new Error("Elegí dos cuentas distintas.");
  const transferenciaId = db.collection("movimientosBancarios").doc().id;
  await db.runTransaction(async (tx) => {
    const ctx = await leerContextoBanco(tx, [origenId, destinoId]);
    const nO = ctx.cuentas[origenId].data.nombre;
    const nD = ctx.cuentas[destinoId].data.nombre;
    const fechaMov = fechaMovDesdeIso(fecha);
    escribirMovBanco(tx, ctx, origenId, {
      tipo: "transferencia_salida", signo: -1, monto, concepto: concepto || `Transferencia a ${nD}`,
      referencia, transferenciaId, fechaMov, usuarioId, usuarioNombre,
    });
    escribirMovBanco(tx, ctx, destinoId, {
      tipo: "transferencia_entrada", signo: 1, monto, concepto: concepto || `Transferencia desde ${nO}`,
      referencia, transferenciaId, fechaMov, usuarioId, usuarioNombre,
    });
  });
}

/** Selección de cuenta bancaria para cobros/pagos que no son en efectivo. */
function useSeleccionCuentaBancaria(metodo) {
  const todas = useCuentasBancarias();
  const cuentas = todas.filter((c) => c.activo !== false);
  const [cuentaId, setCuentaId] = useState("");
  const [tocado, setTocado] = useState(false);
  useEffect(() => {
    if (metodo === "efectivo") { setCuentaId(""); setTocado(false); return; }
    if (!tocado && !cuentaId && cuentas.length > 0) setCuentaId(cuentas[0].id);
  }, [metodo, cuentas.length, tocado]);
  return { cuentas, cuentaId, elegir: (v) => { setTocado(true); setCuentaId(v); } };
}

function SelectorCuentaBancaria({ metodo, sel, etiqueta }) {
  if (metodo === "efectivo") return null;
  return (
    <div className="field">
      <label>{etiqueta}</label>
      <select value={sel.cuentaId} onChange={(e) => sel.elegir(e.target.value)}>
        <option value="">No registrar en un banco</option>
        {sel.cuentas.map((c) => <option key={c.id} value={c.id}>{c.banco} · {c.nombre}</option>)}
      </select>
      {sel.cuentas.length === 0 ? (
        <div style={{ fontSize: 12, color: "var(--color-text-soft)", marginTop: 4 }}>
          Todavía no hay cuentas bancarias cargadas (Finanzas → Bancos).
        </div>
      ) : null}
    </div>
  );
}

function CuentaBancariaModal({ cuenta, onClose, onGuardar }) {
  const esNueva = !cuenta;
  const [banco, setBanco] = useState(cuenta ? cuenta.banco : "");
  const [nombre, setNombre] = useState(cuenta ? cuenta.nombre : "");
  const [numeroCuenta, setNumeroCuenta] = useState(cuenta ? cuenta.numeroCuenta || "" : "");
  const [titular, setTitular] = useState(cuenta ? cuenta.titular || "" : "");
  const [tipo, setTipo] = useState(cuenta ? cuenta.tipo : "corriente");
  const [saldoInicial, setSaldoInicial] = useState("0");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const guardar = async () => {
    setError("");
    if (!banco.trim()) return setError("Ingresá el banco.");
    if (!nombre.trim()) return setError("Ingresá un nombre o alias para la cuenta.");
    setSaving(true);
    try {
      await onGuardar({
        banco: banco.trim(), nombre: nombre.trim(), numeroCuenta: numeroCuenta.trim(), titular: titular.trim(), tipo,
        saldoInicial: Math.round(Number(saldoInicial) || 0),
      });
    } catch (err) {
      console.error(err);
      setError("No se pudo guardar. Revisá los permisos.");
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal">
        <div className="modal-header">
          <h3>{esNueva ? "Nueva cuenta bancaria" : `Editar ${cuenta.codigo}`}</h3>
          <button type="button" className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          {error ? <div className="form-error">{error}</div> : null}
          <div className="form-grid-2">
            <div className="field"><label>Banco</label><input value={banco} onChange={(e) => setBanco(e.target.value)} placeholder="Ej: Itaú, Continental, Ueno..." /></div>
            <div className="field"><label>Nombre / alias</label><input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Cta. Cte. Gs. principal" /></div>
            <div className="field"><label>N° de cuenta</label><input value={numeroCuenta} onChange={(e) => setNumeroCuenta(e.target.value)} /></div>
            <div className="field"><label>Titular</label><input value={titular} onChange={(e) => setTitular(e.target.value)} /></div>
            <div className="field">
              <label>Tipo</label>
              <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
                {Object.entries(TIPOS_CUENTA_BANCARIA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            {esNueva ? (
              <div className="field">
                <label>Saldo inicial (Gs.)</label>
                <input type="number" step="1" value={saldoInicial} onChange={(e) => setSaldoInicial(e.target.value)} />
              </div>
            ) : (
              <div className="field"><label>Saldo inicial (Gs.)</label><input value={formatoGs(cuenta.saldoInicial)} disabled /></div>
            )}
          </div>
          {esNueva ? <p style={{ fontSize: 12, color: "var(--color-text-soft)" }}>El saldo inicial no se puede cambiar después: los ajustes se registran como depósito o retiro.</p> : null}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={onClose}>Cancelar</button>
          <button type="button" className="btn btn-primary" style={{ width: "auto" }} disabled={saving} onClick={guardar}>{saving ? "Guardando..." : "Guardar"}</button>
        </div>
      </div>
    </div>
  );
}

function MovimientoBancarioModal({ modo, cuentas, cuentaInicialId, usuarioId, usuarioNombre, onClose, onListo }) {
  const [cuentaId, setCuentaId] = useState(cuentaInicialId || (cuentas[0] && cuentas[0].id) || "");
  const [destinoId, setDestinoId] = useState("");
  const [monto, setMonto] = useState("");
  const [fecha, setFecha] = useState(isoLocal(new Date()));
  const [concepto, setConcepto] = useState("");
  const [referencia, setReferencia] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const titulo = { deposito: "Registrar depósito", retiro: "Registrar retiro / débito", transferencia: "Transferencia entre cuentas" }[modo];

  const confirmar = async () => {
    setError("");
    const montoNum = Math.round(Number(monto) || 0);
    if (!cuentaId) return setError("Elegí la cuenta.");
    if (!(montoNum > 0)) return setError("Ingresá un monto mayor a 0.");
    if (!fecha) return setError("Ingresá la fecha.");
    if (modo !== "transferencia" && !concepto.trim()) return setError("Ingresá el concepto (ej: depósito de efectivo, comisión, gastos bancarios).");
    if (modo === "transferencia" && (!destinoId || destinoId === cuentaId)) return setError("Elegí una cuenta de destino distinta del origen.");
    setSaving(true);
    try {
      if (modo === "transferencia") {
        await registrarTransferenciaBancaria({ origenId: cuentaId, destinoId, monto: montoNum, fecha, concepto: concepto.trim(), referencia: referencia.trim(), usuarioId, usuarioNombre });
      } else {
        await registrarMovimientoBancarioManual({ cuentaId, tipo: modo, monto: montoNum, fecha, concepto: concepto.trim(), referencia: referencia.trim(), usuarioId, usuarioNombre });
      }
      onListo("Movimiento registrado.");
    } catch (err) {
      console.error(err);
      setError(err.message || "No se pudo registrar el movimiento.");
      setSaving(false);
    }
  };

  const opciones = cuentas.map((c) => <option key={c.id} value={c.id}>{c.banco} · {c.nombre} ({formatoGs(c.saldo)})</option>);
  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal">
        <div className="modal-header">
          <h3>{titulo}</h3>
          <button type="button" className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          {error ? <div className="form-error">{error}</div> : null}
          <div className="form-grid-2">
            <div className="field">
              <label>{modo === "transferencia" ? "Cuenta de origen" : "Cuenta"}</label>
              <select value={cuentaId} onChange={(e) => setCuentaId(e.target.value)}>{opciones}</select>
            </div>
            {modo === "transferencia" ? (
              <div className="field">
                <label>Cuenta de destino</label>
                <select value={destinoId} onChange={(e) => setDestinoId(e.target.value)}>
                  <option value="">Elegir...</option>
                  {cuentas.filter((c) => c.id !== cuentaId).map((c) => <option key={c.id} value={c.id}>{c.banco} · {c.nombre}</option>)}
                </select>
              </div>
            ) : null}
            <div className="field"><label>Monto (Gs.)</label><input type="number" min="1" step="1" value={monto} onChange={(e) => setMonto(e.target.value)} /></div>
            <div className="field"><label>Fecha del movimiento</label><input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></div>
          </div>
          <div className="field">
            <label>Concepto{modo === "transferencia" ? " (opcional)" : ""}</label>
            <input value={concepto} onChange={(e) => setConcepto(e.target.value)} placeholder={modo === "deposito" ? "Ej: Depósito de efectivo de ventas" : modo === "retiro" ? "Ej: Comisión de mantenimiento" : ""} />
          </div>
          <div className="field">
            <label>N° de boleta / operación (opcional)</label>
            <input value={referencia} onChange={(e) => setReferencia(e.target.value)} />
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={onClose}>Cancelar</button>
          <button type="button" className="btn btn-primary" style={{ width: "auto" }} disabled={saving} onClick={confirmar}>{saving ? "Registrando..." : "Registrar"}</button>
        </div>
      </div>
    </div>
  );
}

function BancosCuentasTab({ cuentas, onNueva, onEditar, onToggle, onMovimiento, onVerMovimientos }) {
  const totalSaldo = cuentas.filter((c) => c.activo !== false).reduce((a, c) => a + (c.saldo || 0), 0);
  return (
    <div>
      <ReporteKpis items={[
        { label: "Saldo total en bancos", value: formatoGs(totalSaldo), sub: `${cuentas.filter((c) => c.activo !== false).length} cuentas activas` },
      ]} />
      <div className="card">
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Código</th><th>Banco</th><th>Cuenta</th><th>N° de cuenta</th><th>Titular</th><th>Tipo</th><th style={{ textAlign: "right" }}>Saldo</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              {cuentas.length === 0 ? (
                <tr><td colSpan={9} style={{ color: "var(--color-text-soft)" }}>Todavía no hay cuentas. Usá "+ Nueva cuenta".</td></tr>
              ) : cuentas.map((c) => (
                <tr key={c.id}>
                  <td>{c.codigo}</td>
                  <td>{c.banco}</td>
                  <td>{c.nombre}</td>
                  <td>{c.numeroCuenta || "—"}</td>
                  <td>{c.titular || "—"}</td>
                  <td>{TIPOS_CUENTA_BANCARIA[c.tipo] || c.tipo}</td>
                  <td style={{ textAlign: "right", fontWeight: 600, color: (c.saldo || 0) < 0 ? "var(--color-danger)" : undefined }}>{formatoGs(c.saldo)}</td>
                  <td><span className={"status-pill " + (c.activo !== false ? "active" : "inactive")}>{c.activo !== false ? "Activa" : "Inactiva"}</span></td>
                  <td>
                    <div className="row-actions">
                      <button className="icon-btn" onClick={() => onVerMovimientos(c.id)}>Movimientos</button>
                      <button className="icon-btn" onClick={() => onEditar(c)}>Editar</button>
                      <button className="icon-btn" onClick={() => onToggle(c)}>{c.activo !== false ? "Desactivar" : "Activar"}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function BancosMovimientosTab({ cuentas, cuentaId, setCuentaId, puedeConciliar, usuarioId, usuarioNombre, empresaNombre, logoDataUrl, showToast }) {
  const [movs, setMovs] = useState(null);
  const [[desde, hasta], setRango] = useState(["", ""]);
  const [estado, setEstado] = useState("");
  const [extracto, setExtracto] = useState("");
  const cuenta = cuentas.find((c) => c.id === cuentaId);

  useEffect(() => {
    if (!cuentaId) { setMovs([]); return; }
    setMovs(null);
    const unsub = db.collection("movimientosBancarios").where("cuentaId", "==", cuentaId).limit(5000).onSnapshot(
      (snap) => setMovs(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => { console.error(err); setMovs([]); }
    );
    return () => unsub();
  }, [cuentaId]);

  const seg = (t) => (t && t.seconds) || 0;
  // Orden cronológico para calcular el saldo corrido; se muestra del más nuevo al más viejo.
  const cron = [...(movs || [])].sort((a, b) => seg(a.fechaMov) - seg(b.fechaMov) || seg(a.fecha) - seg(b.fecha));
  let acum = cuenta ? cuenta.saldoInicial || 0 : 0;
  const conSaldo = cron.map((m) => { acum += m.signo * m.monto; return { ...m, saldoCorrido: acum }; }).reverse();
  const visibles = conSaldo.filter((m) => {
    const iso = m.fechaMov && m.fechaMov.toDate ? isoLocal(m.fechaMov.toDate()) : "";
    if (desde && iso < desde) return false;
    if (hasta && iso > hasta) return false;
    if (estado === "pendiente" && m.conciliado) return false;
    if (estado === "conciliado" && !m.conciliado) return false;
    return true;
  });

  const saldoConciliado = (cuenta ? cuenta.saldoInicial || 0 : 0) + (movs || []).filter((m) => m.conciliado).reduce((a, m) => a + m.signo * m.monto, 0);
  const pendientes = (movs || []).filter((m) => !m.conciliado);
  const netoPendiente = pendientes.reduce((a, m) => a + m.signo * m.monto, 0);
  const extractoNum = extracto === "" ? null : Math.round(Number(extracto));
  const diferencia = extractoNum === null ? null : extractoNum - saldoConciliado;

  const marcar = async (lista, valor) => {
    try {
      const campos = valor
        ? { conciliado: true, conciliadoEn: firebase.firestore.FieldValue.serverTimestamp(), conciliadoPorId: usuarioId, conciliadoPorNombre: usuarioNombre }
        : { conciliado: false, conciliadoEn: null, conciliadoPorId: null, conciliadoPorNombre: null };
      for (let i = 0; i < lista.length; i += 400) {
        const batch = db.batch();
        lista.slice(i, i + 400).forEach((m) => batch.update(db.collection("movimientosBancarios").doc(m.id), campos));
        await batch.commit();
      }
    } catch (err) {
      console.error(err);
      showToast("No se pudo actualizar la conciliación. Revisá los permisos.");
    }
  };

  const fmtFecha = (t) => (t && t.toDate ? t.toDate().toLocaleDateString("es-PY") : "—");
  const columnas = [
    { key: "fechaTxt", label: "Fecha", tipo: "txt" },
    { key: "codigoMov", label: "Código", tipo: "txt" },
    { key: "concepto", label: "Concepto", tipo: "txt" },
    { key: "tipoTxt", label: "Tipo", tipo: "txt" },
    { key: "referencia", label: "Referencia", tipo: "txt" },
    { key: "ingreso", label: "Ingreso", tipo: "gs" },
    { key: "egreso", label: "Egreso", tipo: "gs" },
    { key: "saldoCorrido", label: "Saldo", tipo: "gs" },
    { key: "concTxt", label: "Conciliado", tipo: "txt" },
  ];
  const filasExport = visibles.map((m) => ({
    fechaTxt: fmtFecha(m.fechaMov), codigoMov: m.codigoMov, concepto: m.concepto, tipoTxt: TIPOS_MOV_BANCARIO[m.tipo] || m.tipo,
    referencia: m.referencia || "", ingreso: m.signo > 0 ? m.monto : "", egreso: m.signo < 0 ? m.monto : "",
    saldoCorrido: m.saldoCorrido, concTxt: m.conciliado ? "Sí" : "No",
  }));
  const totalesExport = {
    fechaTxt: "TOTAL", concepto: `${visibles.length} movimientos`,
    ingreso: visibles.filter((m) => m.signo > 0).reduce((a, m) => a + m.monto, 0),
    egreso: visibles.filter((m) => m.signo < 0).reduce((a, m) => a + m.monto, 0),
  };
  const nombreArchivo = `movimientos-bancarios_${cuenta ? cuenta.codigo : ""}_${isoLocal(new Date())}`;
  const subtitulo = cuenta ? `${cuenta.banco} · ${cuenta.nombre}${cuenta.numeroCuenta ? " · " + cuenta.numeroCuenta : ""}` : "";

  return (
    <div>
      <div className="card">
        <div className="card-body" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}>
          <div className="field" style={{ marginBottom: 0, flex: "2 1 240px" }}>
            <label>Cuenta</label>
            <select value={cuentaId} onChange={(e) => setCuentaId(e.target.value)}>
              {cuentas.map((c) => <option key={c.id} value={c.id}>{c.banco} · {c.nombre}</option>)}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}><label>Desde</label><input type="date" value={desde} onChange={(e) => setRango([e.target.value, hasta])} /></div>
          <div className="field" style={{ marginBottom: 0 }}><label>Hasta</label><input type="date" value={hasta} onChange={(e) => setRango([desde, e.target.value])} /></div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Conciliación</label>
            <select value={estado} onChange={(e) => setEstado(e.target.value)}>
              <option value="">Todos</option>
              <option value="pendiente">Pendientes</option>
              <option value="conciliado">Conciliados</option>
            </select>
          </div>
          <ReporteAcciones
            deshabilitado={visibles.length === 0}
            onExcel={() => exportarReporteExcel({ nombreArchivo, hoja: "Movimientos", columnas, filas: filasExport, totales: totalesExport })}
            onPdf={() => exportarReportePDF({ nombreArchivo, titulo: "Movimientos bancarios", subtitulo, columnas, filas: filasExport, totales: totalesExport, empresaNombre, logoDataUrl, horizontal: true })}
          />
        </div>
      </div>

      {cuenta ? (
        <ReporteKpis items={[
          { label: "Saldo en libros", value: formatoGs(cuenta.saldo), sub: "Según los movimientos registrados" },
          { label: "Saldo conciliado", value: formatoGs(saldoConciliado), sub: "Solo movimientos tildados" },
          { label: "Pendientes de conciliar", value: String(pendientes.length), sub: `Neto ${formatoGs(netoPendiente)}` },
        ]} />
      ) : null}

      {cuenta ? (
        <div className="card" style={{ marginBottom: 12 }}>
          <div className="card-body" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
            <div className="field" style={{ marginBottom: 0, maxWidth: 260 }}>
              <label>Saldo según extracto bancario (Gs.)</label>
              <input type="number" step="1" value={extracto} onChange={(e) => setExtracto(e.target.value)} placeholder="Opcional, para comparar" />
            </div>
            {diferencia !== null ? (
              <div style={{ fontSize: 13.5, paddingBottom: 8, color: diferencia === 0 ? "var(--color-success)" : "var(--color-danger)" }}>
                {diferencia === 0
                  ? "El extracto coincide con el saldo conciliado."
                  : `Diferencia contra el saldo conciliado: ${formatoGs(diferencia)}. Revisá los movimientos que faltan tildar o registrar.`}
              </div>
            ) : null}
            {puedeConciliar && visibles.some((m) => !m.conciliado) ? (
              <button type="button" className="btn btn-secondary" style={{ width: "auto", marginLeft: "auto" }}
                onClick={() => marcar(visibles.filter((m) => !m.conciliado), true)}>
                Conciliar los {visibles.filter((m) => !m.conciliado).length} pendientes visibles
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                {puedeConciliar ? <th>Conc.</th> : null}
                <th>Fecha</th><th>Código</th><th>Concepto</th><th>Tipo</th><th>Referencia</th>
                <th style={{ textAlign: "right" }}>Ingreso</th><th style={{ textAlign: "right" }}>Egreso</th><th style={{ textAlign: "right" }}>Saldo</th>
                {!puedeConciliar ? <th>Conciliado</th> : null}
              </tr>
            </thead>
            <tbody>
              {!cuenta ? (
                <tr><td colSpan={10} style={{ color: "var(--color-text-soft)" }}>Primero cargá una cuenta bancaria.</td></tr>
              ) : movs === null ? (
                <tr><td colSpan={10}>Cargando...</td></tr>
              ) : visibles.length === 0 ? (
                <tr><td colSpan={10} style={{ color: "var(--color-text-soft)" }}>No hay movimientos para mostrar.</td></tr>
              ) : visibles.map((m) => (
                <tr key={m.id}>
                  {puedeConciliar ? (
                    <td><input type="checkbox" checked={!!m.conciliado} onChange={(e) => marcar([m], e.target.checked)} title={m.conciliado ? `Conciliado por ${m.conciliadoPorNombre || ""}` : "Marcar como conciliado"} /></td>
                  ) : null}
                  <td>{fmtFecha(m.fechaMov)}</td>
                  <td>{m.codigoMov}</td>
                  <td>{m.concepto}</td>
                  <td>{TIPOS_MOV_BANCARIO[m.tipo] || m.tipo}</td>
                  <td>{m.referencia || "—"}</td>
                  <td style={{ textAlign: "right" }}>{m.signo > 0 ? nfRep(m.monto) : ""}</td>
                  <td style={{ textAlign: "right" }}>{m.signo < 0 ? nfRep(m.monto) : ""}</td>
                  <td style={{ textAlign: "right" }}>{nfRep(m.saldoCorrido)}</td>
                  {!puedeConciliar ? <td>{m.conciliado ? "Sí" : "No"}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function BancosPage({ currentUid, currentUserName, role, empresaNombre, logoDataUrl }) {
  const cuentas = useCuentasBancarias();
  const [tab, setTab] = useState("cuentas");
  const [cuentaId, setCuentaId] = useState("");
  const [editando, setEditando] = useState(undefined); // undefined = cerrado, null = nueva, objeto = editar
  const [movModo, setMovModo] = useState(null);
  const [toast, setToast] = useState("");
  const puedeConciliar = hasActionAccess(role, "finanzas.conciliar");
  const activas = cuentas.filter((c) => c.activo !== false);

  useEffect(() => {
    if (!cuentaId && cuentas.length > 0) setCuentaId(cuentas[0].id);
  }, [cuentas.length]);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(""), 2600); };

  const guardarCuenta = async (datos) => {
    if (editando) {
      await db.collection("cuentasBancarias").doc(editando.id).update({
        banco: datos.banco, nombre: datos.nombre, numeroCuenta: datos.numeroCuenta || null, titular: datos.titular || null, tipo: datos.tipo,
        actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
      });
      showToast("Cuenta actualizada.");
    } else {
      await crearCuentaBancaria(datos);
      showToast("Cuenta creada.");
    }
    setEditando(undefined);
  };

  const toggleCuenta = async (c) => {
    try {
      await db.collection("cuentasBancarias").doc(c.id).update({ activo: c.activo === false, actualizadoEn: firebase.firestore.FieldValue.serverTimestamp() });
    } catch (err) { console.error(err); showToast("No se pudo cambiar el estado."); }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Bancos</h1>
          <p>Cuentas bancarias, depósitos, retiros y transferencias. Los cobros y pagos que no son en efectivo se acreditan o debitan acá, y todo se puede conciliar contra el extracto.</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn btn-secondary" style={{ width: "auto" }} disabled={activas.length === 0} onClick={() => setMovModo("deposito")}>Depósito</button>
          <button className="btn btn-secondary" style={{ width: "auto" }} disabled={activas.length === 0} onClick={() => setMovModo("retiro")}>Retiro / débito</button>
          <button className="btn btn-secondary" style={{ width: "auto" }} disabled={activas.length < 2} onClick={() => setMovModo("transferencia")}>Transferencia</button>
          <button className="btn btn-primary" style={{ width: "auto" }} onClick={() => setEditando(null)}>+ Nueva cuenta</button>
        </div>
      </div>

      <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
        {[["cuentas", "Cuentas"], ["movimientos", "Movimientos y conciliación"]].map(([k, t]) => (
          <button key={k} type="button" className={"btn " + (tab === k ? "btn-primary" : "btn-secondary")} style={{ width: "auto" }} onClick={() => setTab(k)}>{t}</button>
        ))}
      </div>

      {tab === "cuentas" ? (
        <BancosCuentasTab cuentas={cuentas} onNueva={() => setEditando(null)} onEditar={(c) => setEditando(c)} onToggle={toggleCuenta}
          onVerMovimientos={(id) => { setCuentaId(id); setTab("movimientos"); }} />
      ) : (
        <BancosMovimientosTab cuentas={cuentas} cuentaId={cuentaId} setCuentaId={setCuentaId} puedeConciliar={puedeConciliar}
          usuarioId={currentUid} usuarioNombre={currentUserName} empresaNombre={empresaNombre} logoDataUrl={logoDataUrl} showToast={showToast} />
      )}

      {editando !== undefined ? (
        <CuentaBancariaModal cuenta={editando} onClose={() => setEditando(undefined)} onGuardar={guardarCuenta} />
      ) : null}
      {movModo ? (
        <MovimientoBancarioModal modo={movModo} cuentas={activas} cuentaInicialId={tab === "movimientos" ? cuentaId : ""}
          usuarioId={currentUid} usuarioNombre={currentUserName}
          onClose={() => setMovModo(null)} onListo={(m) => { setMovModo(null); showToast(m); }} />
      ) : null}
      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Informes · Ventas, Stock y Compras                                   */
/* Cada informe se calcula en el navegador con los datos del período    */
/* elegido y se puede exportar a Excel y PDF.                           */
/* ------------------------------------------------------------------ */

const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const PRESETS_PERIODO = {
  hoy: () => { const h = new Date(); return [isoLocal(h), isoLocal(h)]; },
  mes: () => { const h = new Date(); return [isoLocal(new Date(h.getFullYear(), h.getMonth(), 1)), isoLocal(h)]; },
  mesAnterior: () => { const h = new Date(); return [isoLocal(new Date(h.getFullYear(), h.getMonth() - 1, 1)), isoLocal(new Date(h.getFullYear(), h.getMonth(), 0))]; },
  ultimos30: () => { const h = new Date(); const d = new Date(h); d.setDate(d.getDate() - 29); return [isoLocal(d), isoLocal(h)]; },
};

const tsInicio = (iso) => firebase.firestore.Timestamp.fromDate(new Date(iso + "T00:00:00"));
const tsFin = (iso) => firebase.firestore.Timestamp.fromDate(new Date(iso + "T23:59:59.999"));
const nfRep = (v) => Math.round(Number(v) || 0).toLocaleString("es-PY");

function formatearCeldaReporte(col, v) {
  if (v === null || v === undefined || v === "") return "";
  if (col.tipo === "gs" || col.tipo === "num") return nfRep(v);
  if (col.tipo === "pct") return (Number(v) || 0).toFixed(1).replace(".", ",") + " %";
  return String(v);
}

function exportarReporteExcel({ nombreArchivo, hoja, columnas, filas, totales }) {
  const mapear = (f) => {
    const o = {};
    columnas.forEach((c) => { o[c.label] = f[c.key] === undefined || f[c.key] === null ? "" : f[c.key]; });
    return o;
  };
  const datos = filas.map(mapear);
  if (totales) datos.push(mapear(totales));
  const ws = XLSX.utils.json_to_sheet(datos);
  ws["!cols"] = columnas.map((c) => ({ wch: Math.max(c.label.length + 2, c.tipo === "txt" ? 28 : 14) }));
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, ws, (hoja || "Informe").slice(0, 31));
  XLSX.writeFile(libro, `${nombreArchivo}.xlsx`);
}

async function exportarReportePDF({ nombreArchivo, titulo, subtitulo, columnas, filas, totales, empresaNombre, logoDataUrl, horizontal }) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: horizontal ? "landscape" : "portrait", unit: "mm", format: "a4" });
  const margen = 12;
  let y = 12;
  let xTexto = margen;

  if (logoDataUrl) {
    const dims = await obtenerDimensionesImagen(logoDataUrl);
    if (dims && dims.w > 0) {
      let w = 26; let h = w * (dims.h / dims.w);
      if (h > 14) { h = 14; w = h * (dims.w / dims.h); }
      doc.addImage(logoDataUrl, /^data:image\/jpe?g/i.test(logoDataUrl) ? "JPEG" : "PNG", margen, y, w, h);
      xTexto = margen + w + 6;
    }
  }
  doc.setFont(undefined, "bold");
  doc.setFontSize(13);
  doc.text(empresaNombre || "", xTexto, y + 5);
  doc.setFontSize(11);
  doc.text(titulo, xTexto, y + 11);
  doc.setFont(undefined, "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(110, 103, 96);
  doc.text(`${subtitulo || ""}${subtitulo ? " · " : ""}Generado el ${new Date().toLocaleString("es-PY")}`, xTexto, y + 16);
  doc.setTextColor(0);

  const cuerpo = filas.map((f) => columnas.map((c) => formatearCeldaReporte(c, f[c.key])));
  const pie = totales ? [columnas.map((c) => formatearCeldaReporte(c, totales[c.key]))] : undefined;
  const alinear = {};
  columnas.forEach((c, i) => { if (c.tipo !== "txt") alinear[i] = { halign: "right" }; });

  doc.autoTable({
    startY: y + 22,
    head: [columnas.map((c) => c.label)],
    body: cuerpo,
    foot: pie,
    margin: { left: margen, right: margen },
    styles: { fontSize: horizontal ? 7.5 : 8.5, cellPadding: 1.8 },
    headStyles: { fillColor: [156, 59, 87], textColor: 255 },
    footStyles: { fillColor: [235, 235, 235], textColor: 0, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [247, 245, 241] },
    columnStyles: alinear,
    didParseCell: (d) => {
      if ((d.section === "head" || d.section === "foot") && alinear[d.column.index]) d.cell.styles.halign = "right";
    },
  });
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(110, 103, 96);
    const w = doc.internal.pageSize.getWidth();
    const h = doc.internal.pageSize.getHeight();
    doc.text(`Página ${i} de ${total}`, w - margen, h - 6, { align: "right" });
  }
  doc.save(`${nombreArchivo}.pdf`);
}

function ReporteFiltroPeriodo({ desde, hasta, onCambiar }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}>
      <div className="field" style={{ marginBottom: 0 }}>
        <label>Desde</label>
        <input type="date" value={desde} onChange={(e) => onCambiar(e.target.value, hasta)} />
      </div>
      <div className="field" style={{ marginBottom: 0 }}>
        <label>Hasta</label>
        <input type="date" value={hasta} onChange={(e) => onCambiar(desde, e.target.value)} />
      </div>
      {[["hoy", "Hoy"], ["mes", "Este mes"], ["mesAnterior", "Mes anterior"], ["ultimos30", "Últimos 30 días"]].map(([k, t]) => (
        <button key={k} type="button" className="btn btn-secondary" style={{ width: "auto" }}
          onClick={() => { const [d, h] = PRESETS_PERIODO[k](); onCambiar(d, h); }}>{t}</button>
      ))}
    </div>
  );
}

function ReporteTabla({ columnas, filas, totales, cargando, vacio }) {
  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead><tr>{columnas.map((c) => <th key={c.key} style={c.tipo !== "txt" ? { textAlign: "right" } : null}>{c.label}</th>)}</tr></thead>
        <tbody>
          {cargando ? (
            <tr><td colSpan={columnas.length}>Cargando...</td></tr>
          ) : filas.length === 0 ? (
            <tr><td colSpan={columnas.length} style={{ color: "var(--color-text-soft)" }}>{vacio || "Sin datos para el período elegido."}</td></tr>
          ) : filas.map((f, i) => (
            <tr key={i}>{columnas.map((c) => <td key={c.key} style={c.tipo !== "txt" ? { textAlign: "right" } : null}>{formatearCeldaReporte(c, f[c.key])}</td>)}</tr>
          ))}
        </tbody>
        {totales && filas.length > 0 ? (
          <tfoot><tr>{columnas.map((c) => <td key={c.key} style={{ fontWeight: 700, ...(c.tipo !== "txt" ? { textAlign: "right" } : null) }}>{formatearCeldaReporte(c, totales[c.key])}</td>)}</tr></tfoot>
        ) : null}
      </table>
    </div>
  );
}

function ReporteKpis({ items }) {
  return (
    <div className="kpi-grid" style={{ marginBottom: 16 }}>
      {items.map((k) => (
        <div className="kpi-card" key={k.label}>
          <div className="kpi-label">{k.label}</div>
          <div className="kpi-value small">{k.value}</div>
          {k.sub ? <div className="kpi-sub">{k.sub}</div> : null}
        </div>
      ))}
    </div>
  );
}

function ReporteAcciones({ onExcel, onPdf, deshabilitado }) {
  return (
    <div style={{ display: "flex", gap: 8 }}>
      <button type="button" className="btn btn-secondary" style={{ width: "auto" }} disabled={deshabilitado} onClick={onExcel}>Exportar Excel</button>
      <button type="button" className="btn btn-secondary" style={{ width: "auto" }} disabled={deshabilitado} onClick={onPdf}>Exportar PDF</button>
    </div>
  );
}

/** Suma `valor` en el grupo `clave` de un mapa de acumuladores. */
function acumularGrupo(mapa, clave, etiqueta, ventas, cantidad, monto) {
  const g = mapa[clave] || (mapa[clave] = { grupo: etiqueta, ventas: 0, cantidad: 0, monto: 0 });
  g.ventas += ventas; g.cantidad += cantidad; g.monto += monto;
}

/* ---------------- Informe de ventas ---------------- */

function InformeVentasPage({ empresaNombre, logoDataUrl }) {
  const [[desde, hasta], setRango] = useState(PRESETS_PERIODO.mes());
  const [agrupar, setAgrupar] = useState("producto");
  const [ventas, setVentas] = useState(null);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    if (!desde || !hasta || desde > hasta) { setVentas([]); return; }
    setVentas(null); setAviso("");
    db.collection("ventas").where("fecha", ">=", tsInicio(desde)).where("fecha", "<=", tsFin(hasta)).orderBy("fecha", "desc").limit(5000).get()
      .then((snap) => {
        setVentas(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        if (snap.size >= 5000) setAviso("Hay más de 5.000 ventas en el período: se muestran las 5.000 más recientes. Acotá las fechas.");
      })
      .catch((err) => { console.error(err); setVentas([]); setAviso("No se pudieron leer las ventas (revisá tus permisos)."); });
  }, [desde, hasta]);

  const lista = ventas || [];
  const validas = lista.filter((v) => v.estado === "emitida");
  const anuladas = lista.length - validas.length;
  const total = validas.reduce((a, v) => a + (v.total || 0), 0);
  const descuentos = validas.reduce((a, v) => a + (v.descuento || 0), 0);
  const ivaTotal = validas.reduce((a, v) => a + ((v.liquidacionIva || calcularLiquidacionIva(v.items || [], v.descuento)).totalIva || 0), 0);
  const credito = validas.reduce((a, v) => a + (v.condicion === "credito" ? (v.pagos || []).filter((p) => p.metodo === "credito").reduce((s, p) => s + p.monto, 0) : 0), 0);

  const mapa = {};
  validas.forEach((v) => {
    const fecha = v.fecha && v.fecha.toDate ? v.fecha.toDate() : null;
    const unidades = (v.items || []).reduce((a, it) => a + (it.cantidad || 0), 0);
    if (agrupar === "producto") {
      (v.items || []).forEach((it) => acumularGrupo(mapa, it.productoId, it.nombreProducto, 1, it.cantidad || 0, it.subtotal || 0));
    } else if (agrupar === "pago") {
      (v.pagos || []).forEach((p) => acumularGrupo(mapa, p.metodo, METODOS_PAGO[p.metodo] || p.metodo, 1, 0, p.monto || 0));
    } else if (agrupar === "cliente") {
      acumularGrupo(mapa, v.clienteId || "cf", v.clienteNombre || "Consumidor final", 1, unidades, v.total || 0);
    } else if (agrupar === "vendedor") {
      acumularGrupo(mapa, v.vendedorId || "_sin", v.vendedorId ? (v.vendedorNombre || "—") : "Sin vendedor", 1, unidades, v.total || 0);
    } else if (agrupar === "usuario") {
      acumularGrupo(mapa, v.usuarioId || "-", v.usuarioNombre || "—", 1, unidades, v.total || 0);
    } else if (agrupar === "dia" && fecha) {
      const k = isoLocal(fecha);
      acumularGrupo(mapa, k, k.split("-").reverse().join("/"), 1, unidades, v.total || 0);
    }
  });
  let grupos = Object.entries(mapa).map(([k, g]) => ({ clave: k, ...g }));
  grupos = agrupar === "dia" ? grupos.sort((a, b) => (a.clave < b.clave ? -1 : 1)) : grupos.sort((a, b) => b.monto - a.monto);
  const sumaGrupos = grupos.reduce((a, g) => a + g.monto, 0) || 1;
  const filas = grupos.map((g) => ({ ...g, pct: (g.monto / sumaGrupos) * 100 }));

  const etiquetaGrupo = { producto: "Producto", cliente: "Cliente", pago: "Forma de pago", dia: "Día", usuario: "Usuario que registró", vendedor: "Vendedor" }[agrupar];
  const columnas = [
    { key: "grupo", label: etiquetaGrupo, tipo: "txt" },
    { key: "ventas", label: "N° de ventas", tipo: "num" },
    ...(agrupar === "pago" ? [] : [{ key: "cantidad", label: "Unidades", tipo: "num" }]),
    { key: "monto", label: "Monto (Gs.)", tipo: "gs" },
    { key: "pct", label: "% del total", tipo: "pct" },
  ];
  const totales = { grupo: "TOTAL", ventas: agrupar === "producto" ? "" : validas.length, cantidad: filas.reduce((a, f) => a + f.cantidad, 0), monto: filas.reduce((a, f) => a + f.monto, 0), pct: filas.length ? 100 : "" };
  const nombreArchivo = `informe-ventas-por-${agrupar}_${desde}_${hasta}`;
  const subtitulo = `Período ${desde.split("-").reverse().join("/")} al ${hasta.split("-").reverse().join("/")} · agrupado por ${etiquetaGrupo.toLowerCase()}`;
  const nota = agrupar === "producto" ? "Por producto se suma el valor de venta de cada ítem (antes del descuento general de la venta)." : "";

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Informe de ventas</h1>
          <p>Ventas emitidas del período. Las ventas anuladas no se cuentan.</p>
        </div>
        <ReporteAcciones
          deshabilitado={!ventas || filas.length === 0}
          onExcel={() => exportarReporteExcel({ nombreArchivo, hoja: "Ventas", columnas, filas, totales })}
          onPdf={() => exportarReportePDF({ nombreArchivo, titulo: "Informe de ventas", subtitulo, columnas, filas, totales, empresaNombre, logoDataUrl })}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <ReporteFiltroPeriodo desde={desde} hasta={hasta} onCambiar={(d, h) => setRango([d, h])} />
          <div className="field" style={{ maxWidth: 260, marginTop: 12, marginBottom: 0 }}>
            <label>Agrupar por</label>
            <select value={agrupar} onChange={(e) => setAgrupar(e.target.value)}>
              <option value="producto">Producto</option>
              <option value="cliente">Cliente</option>
              <option value="pago">Forma de pago</option>
              <option value="dia">Día</option>
              <option value="vendedor">Vendedor</option>
              <option value="usuario">Usuario que registró la venta</option>
            </select>
          </div>
          {aviso ? <div className="form-error" style={{ marginTop: 10 }}>{aviso}</div> : null}
        </div>
      </div>

      <ReporteKpis items={[
        { label: "Total vendido", value: formatoGs(total), sub: `${validas.length} ventas${anuladas ? ` · ${anuladas} anuladas` : ""}` },
        { label: "Ticket promedio", value: formatoGs(validas.length ? total / validas.length : 0) },
        { label: "Descuentos", value: formatoGs(descuentos) },
        { label: "IVA incluido", value: formatoGs(ivaTotal) },
        { label: "Ventas a crédito", value: formatoGs(credito) },
      ]} />

      <div className="card">
        <ReporteTabla columnas={columnas} filas={filas} totales={totales} cargando={ventas === null} />
        {nota ? <div className="card-body" style={{ fontSize: 12, color: "var(--color-text-soft)" }}>{nota}</div> : null}
      </div>
    </div>
  );
}

/* ---------------- Informe de stock ---------------- */

function InformeStockPage({ empresaNombre, logoDataUrl }) {
  const productos = useColeccionSimple("productos");
  const depositos = useColeccionSimple("depositos");
  const marcas = useColeccionSimple("marcas");
  const categorias = useColeccionSimple("categorias");
  const [depositoId, setDepositoId] = useState("");
  const [marcaId, setMarcaId] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [soloConStock, setSoloConStock] = useState(true);
  const [soloSinVentas, setSoloSinVentas] = useState(false);
  const [vendido90, setVendido90] = useState(null); // mapa productoId -> unidades; null = cargando; false = sin permiso

  useEffect(() => {
    const d = new Date(); d.setDate(d.getDate() - 90);
    db.collection("ventas").where("fecha", ">=", firebase.firestore.Timestamp.fromDate(d)).limit(5000).get()
      .then((snap) => {
        const m = {};
        snap.docs.forEach((x) => {
          const v = x.data();
          if (v.estado !== "emitida") return;
          (v.items || []).forEach((it) => { m[it.productoId] = (m[it.productoId] || 0) + (it.cantidad || 0); });
        });
        setVendido90(m);
      })
      .catch((err) => { console.warn(err.code); setVendido90(false); });
  }, []);

  const nombre = (lista, id) => (lista.find((x) => x.id === id) || {}).nombre || "";
  const depActivos = depositos.filter((d) => d.activo !== false);
  const depMostrar = depositoId ? depActivos.filter((d) => d.id === depositoId) : depActivos;

  let filas = productos.filter((p) => p.activo !== false).map((p) => {
    const por = p.stockPorDeposito || {};
    const stock = depositoId ? (por[depositoId] || 0) : (typeof p.stockTotal === "number" ? p.stockTotal : Object.values(por).reduce((a, b) => a + b, 0));
    const costo = typeof p.costoUltimo === "number" ? p.costoUltimo : null;
    const vendido = vendido90 ? (vendido90[p.id] || 0) : null;
    const fila = {
      codigo: p.codigoInterno || "", producto: p.nombre || "", marca: nombre(marcas, p.marcaId), categoria: nombre(categorias, p.categoriaId),
      stock, costo, valorCosto: costo != null ? stock * costo : null,
      precio: p.precioMinorista != null ? Number(p.precioMinorista) : null,
      valorVenta: p.precioMinorista != null ? stock * Number(p.precioMinorista) : null,
      vendido, _marcaId: p.marcaId, _categoriaId: p.categoriaId,
    };
    depMostrar.forEach((d) => { fila["dep_" + d.id] = por[d.id] || 0; });
    return fila;
  });
  if (marcaId) filas = filas.filter((f) => f._marcaId === marcaId);
  if (categoriaId) filas = filas.filter((f) => f._categoriaId === categoriaId);
  if (soloConStock) filas = filas.filter((f) => f.stock > 0);
  if (soloSinVentas && vendido90) filas = filas.filter((f) => f.stock > 0 && f.vendido === 0);
  filas.sort((a, b) => (b.valorCosto || 0) - (a.valorCosto || 0) || a.producto.localeCompare(b.producto));

  const columnas = [
    { key: "codigo", label: "Código", tipo: "txt" },
    { key: "producto", label: "Producto", tipo: "txt" },
    { key: "marca", label: "Marca", tipo: "txt" },
    { key: "categoria", label: "Categoría", tipo: "txt" },
    ...(depositoId ? [] : depMostrar.length > 1 ? depMostrar.map((d) => ({ key: "dep_" + d.id, label: d.nombre, tipo: "num" })) : []),
    { key: "stock", label: depositoId ? "Stock (depósito)" : "Stock total", tipo: "num" },
    { key: "costo", label: "Último costo", tipo: "gs" },
    { key: "valorCosto", label: "Valor al costo", tipo: "gs" },
    { key: "precio", label: "Precio minorista", tipo: "gs" },
    { key: "valorVenta", label: "Valor a precio de venta", tipo: "gs" },
    ...(vendido90 ? [{ key: "vendido", label: "Vendido 90 días", tipo: "num" }] : []),
  ];
  const sum = (k) => filas.reduce((a, f) => a + (f[k] || 0), 0);
  const totales = { codigo: "TOTAL", producto: `${filas.length} productos`, stock: sum("stock"), valorCosto: sum("valorCosto"), valorVenta: sum("valorVenta") };
  depMostrar.forEach((d) => { totales["dep_" + d.id] = sum("dep_" + d.id); });
  const sinCosto = filas.filter((f) => f.stock > 0 && f.costo == null).length;
  const hoy = isoLocal(new Date());
  const nombreArchivo = `informe-stock_${hoy}`;
  const subtitulo = `${depositoId ? "Depósito: " + nombre(depositos, depositoId) : "Todos los depósitos"}`;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Informe de stock</h1>
          <p>Existencias por depósito, valorizadas al último costo y al precio minorista, con las unidades vendidas en los últimos 90 días.</p>
        </div>
        <ReporteAcciones
          deshabilitado={filas.length === 0}
          onExcel={() => exportarReporteExcel({ nombreArchivo, hoja: "Stock", columnas, filas, totales })}
          onPdf={() => exportarReportePDF({ nombreArchivo, titulo: "Informe de stock", subtitulo, columnas, filas, totales, empresaNombre, logoDataUrl, horizontal: true })}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="form-grid-2">
            <div className="field">
              <label>Depósito</label>
              <select value={depositoId} onChange={(e) => setDepositoId(e.target.value)}>
                <option value="">Todos</option>
                {depActivos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Marca</label>
              <select value={marcaId} onChange={(e) => setMarcaId(e.target.value)}>
                <option value="">Todas</option>
                {marcas.filter((m) => m.activo !== false).map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Categoría</label>
              <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
                <option value="">Todas</option>
                {categorias.filter((c) => c.activo !== false).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </div>
          </div>
          <label style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
            <input type="checkbox" checked={soloConStock} onChange={(e) => setSoloConStock(e.target.checked)} /> Solo productos con stock
          </label>
          <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="checkbox" checked={soloSinVentas} disabled={!vendido90} onChange={(e) => setSoloSinVentas(e.target.checked)} />
            Solo con stock y sin ventas en 90 días (baja rotación)
          </label>
        </div>
      </div>

      <ReporteKpis items={[
        { label: "Productos", value: String(filas.length) },
        { label: "Unidades en stock", value: nfRep(sum("stock")) },
        { label: "Valor al costo", value: formatoGs(sum("valorCosto")), sub: sinCosto ? `${sinCosto} productos sin costo cargado` : "" },
        { label: "Valor a precio de venta", value: formatoGs(sum("valorVenta")) },
      ]} />

      <div className="card">
        <ReporteTabla columnas={columnas} filas={filas} totales={totales} cargando={false}
          vacio="No hay productos para mostrar con estos filtros." />
      </div>
    </div>
  );
}

/* ---------------- Informe de compras ---------------- */

function InformeComprasPage({ empresaNombre, logoDataUrl }) {
  const [[desde, hasta], setRango] = useState(PRESETS_PERIODO.mes());
  const [agrupar, setAgrupar] = useState("proveedor");
  const [recepciones, setRecepciones] = useState(null);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    if (!desde || !hasta || desde > hasta) { setRecepciones([]); return; }
    setRecepciones(null); setAviso("");
    db.collection("recepciones").where("fecha", ">=", tsInicio(desde)).where("fecha", "<=", tsFin(hasta)).orderBy("fecha", "desc").limit(5000).get()
      .then((snap) => setRecepciones(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((r) => r.estado !== "anulada")))
      .catch((err) => { console.error(err); setRecepciones([]); setAviso("No se pudieron leer las compras (revisá tus permisos)."); });
  }, [desde, hasta]);

  const lista = recepciones || [];
  const total = lista.reduce((a, r) => a + (r.total || 0), 0);
  const credito = lista.filter((r) => r.condicion === "credito");
  const totalCredito = credito.reduce((a, r) => a + (r.total || 0), 0);
  const saldo = credito.reduce((a, r) => a + (r.saldoPendiente || 0), 0);

  const mapa = {};
  lista.forEach((r) => {
    const fecha = r.fecha && r.fecha.toDate ? r.fecha.toDate() : null;
    const unidades = (r.items || []).reduce((a, it) => a + (it.cantidad || 0), 0);
    if (agrupar === "producto") {
      (r.items || []).forEach((it) => acumularGrupo(mapa, it.productoId, it.nombreProducto, 1, it.cantidad || 0, it.subtotal || 0));
    } else if (agrupar === "proveedor") {
      acumularGrupo(mapa, r.proveedorId, r.proveedorNombre || "—", 1, unidades, r.total || 0);
    } else if (agrupar === "condicion") {
      const c = r.condicion === "credito" ? "Crédito" : "Contado";
      acumularGrupo(mapa, c, c, 1, unidades, r.total || 0);
    } else if (agrupar === "dia" && fecha) {
      const k = isoLocal(fecha);
      acumularGrupo(mapa, k, k.split("-").reverse().join("/"), 1, unidades, r.total || 0);
    }
  });
  let grupos = Object.entries(mapa).map(([k, g]) => ({ clave: k, ...g }));
  grupos = agrupar === "dia" ? grupos.sort((a, b) => (a.clave < b.clave ? -1 : 1)) : grupos.sort((a, b) => b.monto - a.monto);
  const sumaGrupos = grupos.reduce((a, g) => a + g.monto, 0) || 1;
  const filas = grupos.map((g) => ({ ...g, pct: (g.monto / sumaGrupos) * 100, promedio: g.cantidad ? g.monto / g.cantidad : 0 }));

  const etiquetaGrupo = { proveedor: "Proveedor", producto: "Producto", condicion: "Condición de pago", dia: "Día" }[agrupar];
  const columnas = [
    { key: "grupo", label: etiquetaGrupo, tipo: "txt" },
    { key: "ventas", label: "N° de recepciones", tipo: "num" },
    { key: "cantidad", label: "Unidades", tipo: "num" },
    ...(agrupar === "producto" ? [{ key: "promedio", label: "Costo promedio", tipo: "gs" }] : []),
    { key: "monto", label: "Monto (Gs.)", tipo: "gs" },
    { key: "pct", label: "% del total", tipo: "pct" },
  ];
  const totales = { grupo: "TOTAL", ventas: agrupar === "producto" ? "" : lista.length, cantidad: filas.reduce((a, f) => a + f.cantidad, 0), monto: filas.reduce((a, f) => a + f.monto, 0), pct: filas.length ? 100 : "" };
  const nombreArchivo = `informe-compras-por-${agrupar}_${desde}_${hasta}`;
  const subtitulo = `Período ${desde.split("-").reverse().join("/")} al ${hasta.split("-").reverse().join("/")} · agrupado por ${etiquetaGrupo.toLowerCase()}`;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Informe de compras</h1>
          <p>Mercadería recibida en el período (Recepción de mercadería), al costo de la factura del proveedor.</p>
        </div>
        <ReporteAcciones
          deshabilitado={!recepciones || filas.length === 0}
          onExcel={() => exportarReporteExcel({ nombreArchivo, hoja: "Compras", columnas, filas, totales })}
          onPdf={() => exportarReportePDF({ nombreArchivo, titulo: "Informe de compras", subtitulo, columnas, filas, totales, empresaNombre, logoDataUrl })}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <ReporteFiltroPeriodo desde={desde} hasta={hasta} onCambiar={(d, h) => setRango([d, h])} />
          <div className="field" style={{ maxWidth: 260, marginTop: 12, marginBottom: 0 }}>
            <label>Agrupar por</label>
            <select value={agrupar} onChange={(e) => setAgrupar(e.target.value)}>
              <option value="proveedor">Proveedor</option>
              <option value="producto">Producto</option>
              <option value="condicion">Condición de pago</option>
              <option value="dia">Día</option>
            </select>
          </div>
          {aviso ? <div className="form-error" style={{ marginTop: 10 }}>{aviso}</div> : null}
        </div>
      </div>

      <ReporteKpis items={[
        { label: "Total comprado", value: formatoGs(total), sub: `${lista.length} recepciones` },
        { label: "Compras a crédito", value: formatoGs(totalCredito), sub: `${credito.length} facturas` },
        { label: "Saldo pendiente de pago", value: formatoGs(saldo) },
      ]} />

      <div className="card">
        <ReporteTabla columnas={columnas} filas={filas} totales={totales} cargando={recepciones === null} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Stock · Toma de inventario físico (v0.26.0)                          */
/* Se arma una planilla por depósito (y opcionalmente marca/categoría), */
/* se carga el conteo físico y, al aprobarse, el sistema compara contra */
/* el stock vigente y genera los movimientos de ajuste. Deja un acta    */
/* A4 para el legajo. Los productos sin conteo no se tocan.             */
/* ------------------------------------------------------------------ */

const MAX_AJUSTES_POR_INVENTARIO = 220; // límite de escrituras de una transacción de Firestore

async function crearInventario({ depositoId, depositoNombre, marcaId, marcaNombre, categoriaId, categoriaNombre, observaciones, productos, usuarioId, usuarioNombre }) {
  if (!depositoId) throw new Error("Elegí el depósito.");
  if (!productos || productos.length === 0) throw new Error("No hay productos para ese alcance.");
  const contadorRef = db.collection("contadores").doc("inventarios");
  const invRef = db.collection("inventarios").doc();
  let resultado = null;
  await db.runTransaction(async (tx) => {
    const contadorDoc = await tx.get(contadorRef);
    const siguiente = (contadorDoc.exists ? contadorDoc.data().ultimo || 0 : 0) + 1;
    const codigoInventario = "INV-" + String(siguiente).padStart(6, "0");
    const doc = {
      codigoInventario,
      estado: "borrador",
      depositoId,
      depositoNombre: depositoNombre || null,
      marcaId: marcaId || null,
      marcaNombre: marcaNombre || null,
      categoriaId: categoriaId || null,
      categoriaNombre: categoriaNombre || null,
      observaciones: observaciones ? observaciones.trim() : null,
      items: productos.map((p) => ({
        productoId: p.id,
        codigoInterno: p.codigoInterno || "",
        nombreProducto: p.nombre || "",
        contado: null,
      })),
      totalProductos: productos.length,
      usuarioId,
      usuarioNombre,
    };
    tx.set(contadorRef, { ultimo: siguiente }, { merge: true });
    tx.set(invRef, { ...doc, fecha: firebase.firestore.FieldValue.serverTimestamp() });
    resultado = { id: invRef.id, ...doc };
  });
  return resultado;
}

function itemsConConteos(items, conteos) {
  return (items || []).map((it) => {
    const v = conteos[it.productoId];
    return { ...it, contado: v === "" || v === undefined || v === null ? null : Number(v) };
  });
}

async function guardarConteoInventario({ inventarioId, items, conteos }) {
  await db.collection("inventarios").doc(inventarioId).update({
    items: itemsConConteos(items, conteos),
    actualizadoEn: firebase.firestore.FieldValue.serverTimestamp(),
  });
}

async function cerrarInventario({ inventarioId, conteos, usuarioId, usuarioNombre }) {
  const invRef = db.collection("inventarios").doc(inventarioId);
  const contadorMovRef = db.collection("contadores").doc("movimientosStock");
  let resultado = null;

  await db.runTransaction(async (tx) => {
    const invDoc = await tx.get(invRef);
    if (!invDoc.exists) throw new Error("El inventario ya no existe.");
    const inv = invDoc.data();
    if (inv.estado !== "borrador") throw new Error("Este inventario ya fue cerrado.");
    const items = itemsConConteos(inv.items, conteos);
    if (items.some((it) => it.contado !== null && (!Number.isInteger(it.contado) || it.contado < 0))) {
      throw new Error("Los conteos deben ser números enteros iguales o mayores a 0.");
    }
    const contados = items.filter((it) => it.contado !== null);
    if (contados.length === 0) throw new Error("Cargá el conteo de al menos un producto.");

    const productoRefs = contados.map((it) => db.collection("productos").doc(it.productoId));
    const productoDocs = await Promise.all(productoRefs.map((r) => tx.get(r)));
    const contadorMovDoc = await tx.get(contadorMovRef);
    let siguienteMov = contadorMovDoc.exists ? contadorMovDoc.data().ultimo || 0 : 0;
    const dep = inv.depositoId;
    const ahora = firebase.firestore.FieldValue.serverTimestamp();

    const finales = [];
    const ajustes = [];
    contados.forEach((it, i) => {
      const pd = productoDocs[i];
      if (!pd.exists) { finales.push({ ...it, sistema: 0, diferencia: 0, costoUnitario: null, valorDiferencia: null, sinProducto: true }); return; }
      const pdata = pd.data();
      const sistema = (pdata.stockPorDeposito || {})[dep] || 0;
      const diferencia = it.contado - sistema;
      const costo = typeof pdata.costoUltimo === "number" ? pdata.costoUltimo : null;
      const fin = { ...it, sistema, diferencia, costoUnitario: costo, valorDiferencia: costo !== null ? diferencia * costo : null };
      finales.push(fin);
      if (diferencia !== 0) ajustes.push({ it: fin, ref: productoRefs[i], pdata });
    });
    if (ajustes.length > MAX_AJUSTES_POR_INVENTARIO) {
      throw new Error(`Este inventario genera ${ajustes.length} ajustes y el máximo por cierre es ${MAX_AJUSTES_POR_INVENTARIO}. Dividilo por marca o categoría.`);
    }

    ajustes.forEach(({ it, ref, pdata }) => {
      const stockPorDeposito = { ...(pdata.stockPorDeposito || {}) };
      stockPorDeposito[dep] = it.contado;
      const stockTotal = Object.values(stockPorDeposito).reduce((a, b) => a + b, 0);
      tx.update(ref, { stockPorDeposito, stockTotal, actualizadoEn: ahora });
      siguienteMov += 1;
      tx.set(db.collection("movimientosStock").doc(), {
        codigoMovimiento: "M-" + String(siguienteMov).padStart(6, "0"),
        tipo: "ajuste",
        productoId: it.productoId,
        depositoOrigenId: it.diferencia < 0 ? dep : null,
        depositoDestinoId: it.diferencia > 0 ? dep : null,
        cantidad: Math.abs(it.diferencia),
        signo: it.diferencia > 0 ? 1 : -1,
        motivo: `Inventario ${inv.codigoInventario}: ${it.diferencia > 0 ? "sobrante" : "faltante"}`,
        inventarioId,
        codigoInventario: inv.codigoInventario,
        usuarioId,
        usuarioNombre,
        fecha: ahora,
      });
    });
    if (ajustes.length > 0) tx.set(contadorMovRef, { ultimo: siguienteMov }, { merge: true });

    const porId = {};
    finales.forEach((f) => { porId[f.productoId] = f; });
    const itemsFinales = items.map((it) => porId[it.productoId] || it);
    const faltantes = finales.filter((f) => f.diferencia < 0);
    const sobrantes = finales.filter((f) => f.diferencia > 0);
    const totales = {
      totalContados: contados.length,
      totalConDiferencia: ajustes.length,
      unidadesFaltantes: faltantes.reduce((a, f) => a - f.diferencia, 0),
      unidadesSobrantes: sobrantes.reduce((a, f) => a + f.diferencia, 0),
      valorFaltante: faltantes.reduce((a, f) => a - (f.valorDiferencia || 0), 0),
      valorSobrante: sobrantes.reduce((a, f) => a + (f.valorDiferencia || 0), 0),
      itemsSinCosto: finales.filter((f) => f.diferencia !== 0 && f.costoUnitario === null).length,
    };
    const cierre = { estado: "cerrado", items: itemsFinales, ...totales, cerradoPorId: usuarioId, cerradoPorNombre: usuarioNombre, cerradoEn: ahora };
    tx.update(invRef, cierre);
    resultado = { id: inventarioId, ...inv, ...cierre, cerradoEn: null };
  });
  return resultado;
}

async function generarInventarioPDF({ inv, modo }) {
  const esActa = modo === "acta";
  let empresa = {};
  try {
    const cfg = await db.collection("configuracion").doc("general").get();
    if (cfg.exists) empresa = cfg.data();
  } catch (e) { console.warn(e); }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const L = 10, R = 200, ANCHO = R - L, PIE_Y = 287;
  const nf = (v) => Number(v || 0).toLocaleString("es-PY");
  const p2 = (x) => String(x).padStart(2, "0");
  const wEtq = (etq) => { doc.setFont(undefined, "bold"); return doc.getTextWidth(etq) + 2; };
  const fechaDe = (t) => (t && t.toDate ? t.toDate() : null);
  const fmtF = (d) => (d ? `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}` : "—");

  doc.setLineWidth(0.3);
  doc.setDrawColor(0);
  doc.rect(L, 10, ANCHO, 6);
  doc.setFont(undefined, "bold");
  doc.setFontSize(8.5);
  doc.text(esActa ? "ACTA DE TOMA DE INVENTARIO — DOCUMENTO INTERNO SIN VALIDEZ FISCAL" : "PLANILLA DE CONTEO FÍSICO — DOCUMENTO INTERNO", (L + R) / 2, 14.2, { align: "center" });

  const yEmp = 16, altoEmp = 22, xDiv = 135;
  doc.rect(L, yEmp, ANCHO, altoEmp);
  doc.line(xDiv, yEmp, xDiv, yEmp + altoEmp);
  doc.setFontSize(11);
  doc.text(empresa.empresaNombre || "", L + 3, yEmp + 8);
  doc.setFontSize(8);
  doc.setFont(undefined, "normal");
  if (empresa.empresaRuc) doc.text(`RUC: ${empresa.empresaRuc}`, L + 3, yEmp + 14);
  doc.setFont(undefined, "bold");
  doc.setFontSize(10.5);
  doc.text("TOMA DE INVENTARIO", xDiv + 4, yEmp + 9);
  doc.setFontSize(12);
  doc.text(inv.codigoInventario, xDiv + 4, yEmp + 17);

  const yDat = yEmp + altoEmp + 1.5;
  let yc = yDat + 5;
  doc.setFontSize(8.5);
  const alcance = [inv.marcaNombre ? `Marca: ${inv.marcaNombre}` : null, inv.categoriaNombre ? `Categoría: ${inv.categoriaNombre}` : null].filter(Boolean).join(" · ") || "Todos los productos del depósito";
  const bloque = [];
  const linea = (etq, val) => {
    if (val === null || val === undefined || val === "") return;
    bloque.push({ etq, lines: doc.splitTextToSize(String(val), ANCHO - 10 - wEtq(etq)) });
  };
  linea("Depósito:", inv.depositoNombre);
  linea("Alcance:", alcance);
  linea("Fecha de la planilla:", fmtF(fechaDe(inv.fecha) || inv.fechaLocal));
  if (esActa) linea("Fecha de cierre:", fmtF(fechaDe(inv.cerradoEn) || inv.cerradoLocal));
  linea("Planilla creada por:", inv.usuarioNombre);
  if (esActa) linea("Aprobado y ajustado por:", inv.cerradoPorNombre);
  linea("Observaciones:", inv.observaciones);
  const altoDat = 4 + bloque.reduce((a, b) => a + 4.2 * b.lines.length, 0) + 2;
  doc.rect(L, yDat, ANCHO, altoDat);
  bloque.forEach((b) => {
    const x = L + 3 + wEtq(b.etq);
    doc.setFont(undefined, "bold"); doc.text(b.etq, L + 3, yc);
    doc.setFont(undefined, "normal"); doc.text(b.lines, x, yc);
    yc += 4.2 * b.lines.length;
  });

  const estilos = { fontSize: 8, cellPadding: 1.5, lineColor: [0, 0, 0], lineWidth: 0.2, textColor: 0, valign: "middle" };
  const items = inv.items || [];
  if (!esActa) {
    doc.autoTable({
      startY: yDat + altoDat + 3,
      head: [["N°", "Código", "Producto", "Conteo físico", "Observación"]],
      body: items.map((it, i) => [String(i + 1), it.codigoInterno || "", it.nombreProducto || "", "", ""]),
      theme: "grid",
      margin: { left: L, right: 210 - R, bottom: 297 - PIE_Y + 4 },
      styles: { ...estilos, minCellHeight: 7 },
      headStyles: { fillColor: [235, 235, 235], textColor: 0, halign: "center", fontStyle: "bold" },
      columnStyles: { 0: { cellWidth: 10, halign: "center" }, 1: { cellWidth: 24 }, 3: { cellWidth: 28 }, 4: { cellWidth: 40 } },
    });
  } else {
    const contados = items.filter((it) => it.contado !== null && it.contado !== undefined);
    doc.autoTable({
      startY: yDat + altoDat + 3,
      head: [["N°", "Código", "Producto", "Sistema", "Contado", "Diferencia", "Valor dif. (Gs.)"]],
      body: contados.map((it, i) => [
        String(i + 1), it.codigoInterno || "", it.nombreProducto || "", nf(it.sistema), nf(it.contado),
        (it.diferencia > 0 ? "+" : "") + nf(it.diferencia),
        it.valorDiferencia !== null && it.valorDiferencia !== undefined ? (it.valorDiferencia > 0 ? "+" : "") + nf(it.valorDiferencia) : "—",
      ]),
      foot: [
        ["", "", "Productos contados: " + nf(inv.totalContados) + " · Con diferencia: " + nf(inv.totalConDiferencia), "", "", "", ""],
        ["", "", "Faltantes (unidades / valor al costo)", "", "", "-" + nf(inv.unidadesFaltantes), "-" + nf(inv.valorFaltante)],
        ["", "", "Sobrantes (unidades / valor al costo)", "", "", "+" + nf(inv.unidadesSobrantes), "+" + nf(inv.valorSobrante)],
      ],
      showFoot: "lastPage",
      theme: "grid",
      margin: { left: L, right: 210 - R, bottom: 297 - PIE_Y + 4 },
      styles: estilos,
      headStyles: { fillColor: [235, 235, 235], textColor: 0, halign: "center", fontStyle: "bold" },
      footStyles: { fillColor: [245, 245, 245], textColor: 0, fontStyle: "bold" },
      columnStyles: { 0: { cellWidth: 10, halign: "center" }, 1: { cellWidth: 22 }, 3: { cellWidth: 18, halign: "right" }, 4: { cellWidth: 18, halign: "right" }, 5: { cellWidth: 20, halign: "right" }, 6: { cellWidth: 30, halign: "right" } },
      didParseCell: (d) => {
        if (d.section === "foot" && d.row.index === 0 && d.column.index === 2) d.cell.colSpan = 5;
        if (d.section === "foot" && d.column.index >= 5) d.cell.styles.halign = "right";
        if (d.section === "body" && d.column.index >= 5 && String(d.cell.raw).startsWith("-")) d.cell.styles.textColor = [170, 30, 30];
      },
    });
  }

  let yC = doc.lastAutoTable.finalY + 4;
  if (yC + 50 > PIE_Y) { doc.addPage(); yC = 20; }
  doc.setFontSize(8);
  doc.setFont(undefined, "normal");
  if (esActa) {
    const nota = [
      "Los ajustes se aplicaron contra el stock vigente del depósito al momento del cierre; los productos sin conteo no se modificaron.",
      inv.itemsSinCosto > 0 ? `${inv.itemsSinCosto} producto(s) con diferencia no tienen costo cargado y no se valorizan.` : null,
    ].filter(Boolean);
    doc.text(doc.splitTextToSize(nota.join(" "), ANCHO), L, yC);
    yC += 4.2 * doc.splitTextToSize(nota.join(" "), ANCHO).length + 2;
  }
  const yFirma = Math.max(yC + 20, PIE_Y - 28);
  const n = esActa ? 3 : 2;
  const ancho = (ANCHO - 8 * (n - 1)) / n;
  (esActa ? ["Contado por", "Supervisado por", "Aprobado por"] : ["Contado por", "Revisado por"]).forEach((etq, i) => {
    const x = L + i * (ancho + 8);
    doc.line(x, yFirma, x + ancho, yFirma);
    doc.setFont(undefined, "bold");
    doc.text(etq, x + ancho / 2, yFirma + 4, { align: "center" });
  });

  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFont(undefined, "normal");
    doc.setFontSize(7);
    doc.setTextColor(110, 103, 96);
    doc.text("Documento interno para el legajo administrativo. No es una factura ni tiene validez fiscal.", L, 291);
    doc.text(`${inv.codigoInventario} · Página ${i} de ${total}`, R, 291, { align: "right" });
    doc.setTextColor(0);
  }
  doc.save(`${esActa ? "acta-inventario" : "planilla-inventario"}-${inv.codigoInventario}.pdf`);
}

function InventarioNuevoModal({ depositos, marcas, categorias, productos, usuarioNombre, onClose, onCrear }) {
  const [depositoId, setDepositoId] = useState("");
  const [marcaId, setMarcaId] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [soloConStock, setSoloConStock] = useState(false);
  const [observaciones, setObservaciones] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const alcance = productos.filter((p) => {
    if (p.activo === false) return false;
    if (marcaId && p.marcaId !== marcaId) return false;
    if (categoriaId && p.categoriaId !== categoriaId) return false;
    if (soloConStock && !((p.stockPorDeposito || {})[depositoId] > 0)) return false;
    return true;
  }).sort((a, b) => String(a.nombre || "").localeCompare(String(b.nombre || ""), "es"));

  const crear = async () => {
    setError("");
    if (!depositoId) return setError("Elegí el depósito.");
    if (alcance.length === 0) return setError("No hay productos para ese alcance.");
    setSaving(true);
    try {
      const nombre = (lista, id) => ((lista.find((x) => x.id === id) || {}).nombre) || null;
      await onCrear({
        depositoId, depositoNombre: nombre(depositos, depositoId),
        marcaId, marcaNombre: nombre(marcas, marcaId), categoriaId, categoriaNombre: nombre(categorias, categoriaId),
        observaciones, productos: alcance,
      });
    } catch (err) {
      console.error(err);
      setError(err.message || "No se pudo crear la planilla.");
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal">
        <div className="modal-header"><h3>Nueva toma de inventario</h3><button type="button" className="modal-close" onClick={onClose}>×</button></div>
        <div className="modal-body">
          <div className="field">
            <label>Depósito a contar</label>
            <select value={depositoId} onChange={(e) => setDepositoId(e.target.value)}>
              <option value="">Elegir...</option>
              {depositos.filter((d) => d.activo !== false).map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
            </select>
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <div className="field" style={{ flex: "1 1 180px" }}>
              <label>Marca (opcional)</label>
              <select value={marcaId} onChange={(e) => setMarcaId(e.target.value)}>
                <option value="">Todas</option>
                {marcas.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
              </select>
            </div>
            <div className="field" style={{ flex: "1 1 180px" }}>
              <label>Categoría (opcional)</label>
              <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
                <option value="">Todas</option>
                {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </div>
          </div>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, marginBottom: 12 }}>
            <input type="checkbox" checked={soloConStock} onChange={(e) => setSoloConStock(e.target.checked)} />
            Solo productos que el sistema muestra con stock en ese depósito
          </label>
          <div className="field">
            <label>Observaciones (opcional)</label>
            <input value={observaciones} onChange={(e) => setObservaciones(e.target.value)} placeholder="Ej.: inventario de fin de mes" />
          </div>
          <p style={{ fontSize: 12.5, color: "var(--color-text-soft)", margin: 0 }}>
            {depositoId ? `${alcance.length} productos en la planilla.` : "Elegí un depósito para ver cuántos productos entran."} Conviene no mover mercadería de ese depósito mientras se cuenta.
          </p>
          {error ? <div className="form-error" style={{ marginTop: 10 }}>{error}</div> : null}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={onClose}>Cancelar</button>
          <button type="button" className="btn btn-primary" style={{ width: "auto" }} disabled={saving} onClick={crear}>{saving ? "Creando..." : "Crear planilla"}</button>
        </div>
      </div>
    </div>
  );
}

function InventarioDetalle({ inv, productos, role, currentUid, currentUserName, onVolver, onActualizado, showToast }) {
  const puedeCerrar = hasActionAccess(role, "stock.cerrar_inventario");
  const abierto = inv.estado === "borrador";
  const [conteos, setConteos] = useState(() => {
    const c = {};
    (inv.items || []).forEach((it) => { c[it.productoId] = it.contado === null || it.contado === undefined ? "" : String(it.contado); });
    return c;
  });
  const [busqueda, setBusqueda] = useState("");
  const [ciego, setCiego] = useState(false);
  const [soloDif, setSoloDif] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState("");
  const [trabajando, setTrabajando] = useState(false);

  const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const stockSistema = (pid) => {
    const p = productos.find((x) => x.id === pid);
    return p ? ((p.stockPorDeposito || {})[inv.depositoId] || 0) : 0;
  };
  const costoDe = (pid) => { const p = productos.find((x) => x.id === pid); return p && typeof p.costoUltimo === "number" ? p.costoUltimo : null; };
  const nContados = Object.values(conteos).filter((v) => v !== "").length;
  const filaDif = (it) => {
    if (!abierto) return it.contado === null || it.contado === undefined ? null : it.diferencia;
    const v = conteos[it.productoId];
    return v === "" || v === undefined ? null : Number(v) - stockSistema(it.productoId);
  };
  const resumen = (inv.items || []).reduce((a, it) => {
    const d = filaDif(it);
    if (d === null || d === 0 || isNaN(d)) return a;
    const c = abierto ? costoDe(it.productoId) : it.costoUnitario;
    if (d < 0) { a.falt += -d; a.vFalt += c !== null ? -d * c : 0; } else { a.sobr += d; a.vSobr += c !== null ? d * c : 0; }
    a.nDif += 1;
    return a;
  }, { falt: 0, sobr: 0, vFalt: 0, vSobr: 0, nDif: 0 });

  const terminos = norm(busqueda).split(/\s+/).filter(Boolean);
  const visibles = (inv.items || []).filter((it) => {
    if (soloDif) { const d = filaDif(it); if (d === null || d === 0) return false; }
    if (terminos.length === 0) return true;
    const pajar = norm(it.codigoInterno + " " + it.nombreProducto);
    return terminos.every((t) => pajar.includes(t));
  });

  const conteoValido = () => Object.values(conteos).every((v) => v === "" || (/^\d+$/.test(v)));
  const guardar = async () => {
    setError("");
    if (!conteoValido()) return setError("Los conteos deben ser números enteros iguales o mayores a 0.");
    setTrabajando(true);
    try {
      await guardarConteoInventario({ inventarioId: inv.id, items: inv.items, conteos });
      onActualizado({ ...inv, items: itemsConConteos(inv.items, conteos) });
      showToast("Conteo guardado.");
    } catch (err) { console.error(err); setError("No se pudo guardar el conteo."); }
    finally { setTrabajando(false); }
  };
  const cerrar = async () => {
    setError("");
    if (!conteoValido()) return setError("Los conteos deben ser números enteros iguales o mayores a 0.");
    setTrabajando(true);
    try {
      const r = await cerrarInventario({ inventarioId: inv.id, conteos, usuarioId: currentUid, usuarioNombre: currentUserName });
      onActualizado({ ...r, cerradoLocal: new Date() });
      setConfirmando(false);
      showToast("Inventario cerrado. El stock fue ajustado.");
    } catch (err) { console.error(err); setError(err.message || "No se pudo cerrar el inventario."); }
    finally { setTrabajando(false); }
  };
  const descartar = async () => {
    if (!window.confirm("¿Descartar esta planilla? Se pierde el conteo cargado.")) return;
    setTrabajando(true);
    try { await db.collection("inventarios").doc(inv.id).delete(); showToast("Planilla descartada."); onVolver(); }
    catch (err) { console.error(err); setError("No se pudo descartar."); setTrabajando(false); }
  };
  const pdf = async (modo) => {
    try { await generarInventarioPDF({ inv: { ...inv, items: abierto ? itemsConConteos(inv.items, conteos) : inv.items }, modo }); }
    catch (err) { console.error(err); setError("No se pudo generar el PDF."); }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{inv.codigoInventario} · {inv.depositoNombre}</h1>
          <p>{abierto ? "Cargá el conteo físico de cada producto. Lo que dejes vacío no se cuenta y no se modifica." : `Inventario cerrado por ${inv.cerradoPorNombre || "—"}. El stock ya fue ajustado.`}</p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn btn-secondary" style={{ width: "auto" }} onClick={onVolver}>← Volver</button>
          {abierto ? <button className="btn btn-secondary" style={{ width: "auto" }} onClick={() => pdf("planilla")}>Planilla de conteo (PDF)</button> : <button className="btn btn-primary" style={{ width: "auto" }} onClick={() => pdf("acta")}>Acta A4 (PDF)</button>}
        </div>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="card-body" style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div className="field" style={{ marginBottom: 0, flex: "2 1 220px" }}>
            <label>Buscar producto</label>
            <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Código o nombre..." />
          </div>
          {abierto ? (
            <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13 }}>
              <input type="checkbox" checked={ciego} onChange={(e) => setCiego(e.target.checked)} /> Conteo a ciegas (ocultar stock del sistema)
            </label>
          ) : null}
          <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13 }}>
            <input type="checkbox" checked={soloDif} onChange={(e) => setSoloDif(e.target.checked)} /> Solo con diferencia
          </label>
        </div>
        <div className="card-body" style={{ paddingTop: 0, fontSize: 12.5, color: "var(--color-text-soft)" }}>
          {abierto ? `${nContados} de ${(inv.items || []).length} productos contados` : `${inv.totalContados} productos contados`} · {resumen.nDif} con diferencia · faltan {nfRep(resumen.falt)} u. ({formatoGs(resumen.vFalt)}) · sobran {nfRep(resumen.sobr)} u. ({formatoGs(resumen.vSobr)})
        </div>
      </div>

      <div className="card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr><th>Código</th><th>Producto</th>{abierto && ciego ? null : <th>Sistema</th>}<th>Contado</th>{abierto && ciego ? null : <th>Diferencia</th>}</tr>
            </thead>
            <tbody>
              {visibles.length === 0 ? <tr><td colSpan={5} style={{ color: "var(--color-text-soft)" }}>Ningún producto coincide.</td></tr> : visibles.map((it) => {
                const d = filaDif(it);
                const sistema = abierto ? stockSistema(it.productoId) : it.sistema;
                return (
                  <tr key={it.productoId}>
                    <td>{it.codigoInterno}</td>
                    <td style={{ whiteSpace: "normal", minWidth: 180 }}>{it.nombreProducto}</td>
                    {abierto && ciego ? null : <td>{it.contado === null && !abierto ? "—" : sistema}</td>}
                    <td>
                      {abierto ? (
                        <input type="number" min="0" step="1" style={{ width: 90 }} value={conteos[it.productoId] === undefined ? "" : conteos[it.productoId]}
                          onChange={(e) => setConteos((c) => ({ ...c, [it.productoId]: e.target.value }))} />
                      ) : (it.contado === null || it.contado === undefined ? "—" : it.contado)}
                    </td>
                    {abierto && ciego ? null : (
                      <td style={{ fontWeight: d ? 600 : 400, color: d < 0 ? "var(--color-danger)" : d > 0 ? "#2f7a3b" : undefined }}>
                        {d === null || isNaN(d) ? "—" : (d > 0 ? "+" : "") + d}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {error ? <div className="form-error" style={{ marginTop: 12 }}>{error}</div> : null}

      {abierto ? (
        <div style={{ marginTop: 14 }}>
          {confirmando ? (
            <div className="card"><div className="card-body">
              <p style={{ margin: "0 0 10px", fontSize: 13.5, lineHeight: 1.6 }}>
                <strong>Vas a cerrar el inventario.</strong> Se ajusta el stock de {inv.depositoNombre} de los {nContados} productos contados, contra el stock vigente en este momento. Esta acción no se puede deshacer; una corrección posterior se hace con otro inventario.
              </p>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button className="btn btn-primary" style={{ width: "auto" }} disabled={trabajando} onClick={cerrar}>{trabajando ? "Ajustando..." : "Confirmar y ajustar stock"}</button>
                <button className="btn btn-secondary" style={{ width: "auto" }} disabled={trabajando} onClick={() => setConfirmando(false)}>Volver al conteo</button>
              </div>
            </div></div>
          ) : (
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button className="btn btn-secondary" style={{ width: "auto" }} disabled={trabajando} onClick={guardar}>{trabajando ? "Guardando..." : "Guardar conteo"}</button>
              {puedeCerrar ? (
                <button className="btn btn-primary" style={{ width: "auto" }} disabled={trabajando || nContados === 0} onClick={() => setConfirmando(true)}>Aprobar y ajustar stock</button>
              ) : <span style={{ fontSize: 12.5, color: "var(--color-text-soft)", alignSelf: "center" }}>El cierre y el ajuste del stock lo aprueba administración o gerencia.</span>}
              <button className="btn btn-secondary" style={{ width: "auto" }} disabled={trabajando} onClick={descartar}>Descartar planilla</button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

function TomaInventarioPage({ currentUid, currentUserName, role }) {
  const depositos = useColeccionSimple("depositos");
  const marcas = useColeccionSimple("marcas");
  const categorias = useColeccionSimple("categorias");
  const productos = useColeccionSimple("productos");
  const [lista, setLista] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creando, setCreando] = useState(false);
  const [abierto, setAbierto] = useState(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const unsub = db.collection("inventarios").orderBy("fecha", "desc").limit(200).onSnapshot(
      (snap) => { setLista(snap.docs.map((d) => ({ id: d.id, ...d.data() }))); setLoading(false); },
      (err) => { console.error(err); setLoading(false); }
    );
    return () => unsub();
  }, []);

  const showToast = (m) => { setToast(m); setTimeout(() => setToast(""), 3500); };

  if (!hasActionAccess(role, "stock.ajustar")) {
    return <div className="card"><div className="card-body">Tu rol no tiene acceso a la toma de inventario.</div></div>;
  }

  if (abierto) {
    return (
      <div>
        <InventarioDetalle key={abierto.id + abierto.estado} inv={abierto} productos={productos} role={role} currentUid={currentUid} currentUserName={currentUserName}
          onVolver={() => setAbierto(null)} onActualizado={(i) => setAbierto(i)} showToast={showToast} />
        {toast ? <div className="toast">{toast}</div> : null}
      </div>
    );
  }

  const handleCrear = async (datos) => {
    const inv = await crearInventario({ ...datos, usuarioId: currentUid, usuarioNombre: currentUserName });
    setCreando(false);
    setAbierto({ ...inv, fechaLocal: new Date() });
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Toma de inventario</h1>
          <p>Conteo físico por depósito. Se carga el conteo, administración o gerencia lo aprueba y el sistema ajusta el stock y emite un acta A4 para el legajo.</p>
        </div>
        <button className="btn btn-primary" style={{ width: "auto" }} onClick={() => setCreando(true)}>+ Nueva toma de inventario</button>
      </div>
      <div className="card">
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Inventario</th><th>Fecha</th><th>Depósito</th><th>Alcance</th><th>Estado</th><th>Con diferencia</th><th>Faltante / sobrante (al costo)</th><th></th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={8}>Cargando...</td></tr>
                : lista.length === 0 ? <tr><td colSpan={8} style={{ color: "var(--color-text-soft)" }}>Todavía no hay tomas de inventario.</td></tr>
                : lista.map((i) => (
                  <tr key={i.id}>
                    <td>{i.codigoInventario}</td>
                    <td>{i.fecha && i.fecha.toDate ? i.fecha.toDate().toLocaleDateString("es-PY") : "—"}</td>
                    <td>{i.depositoNombre || "—"}</td>
                    <td style={{ whiteSpace: "normal", minWidth: 150 }}>{[i.marcaNombre, i.categoriaNombre].filter(Boolean).join(" · ") || "Todo el depósito"}</td>
                    <td><span className={"status-pill " + (i.estado === "cerrado" ? "active" : "inactive")}>{i.estado === "cerrado" ? "Cerrado" : "En conteo"}</span></td>
                    <td>{i.estado === "cerrado" ? i.totalConDiferencia : "—"}</td>
                    <td>{i.estado === "cerrado" ? `-${formatoGs(i.valorFaltante)} / +${formatoGs(i.valorSobrante)}` : "—"}</td>
                    <td><button className="icon-btn" onClick={() => setAbierto(i)}>{i.estado === "cerrado" ? "Ver" : "Continuar"}</button></td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
      {creando ? <InventarioNuevoModal depositos={depositos} marcas={marcas} categorias={categorias} productos={productos} usuarioNombre={currentUserName} onClose={() => setCreando(false)} onCrear={handleCrear} /> : null}
      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Stock · Movimientos de stock (auditoría, solo lectura)               */
/* Muestra el historial completo de movimientos generados por otras     */
/* operaciones (por ahora, Traslado de mercadería; más adelante también */
/* Compras y Facturación). No se crean movimientos manualmente acá — es */
/* el registro de auditoría de "cómo se movió la mercadería", nunca se  */
/* edita ni se borra nada desde esta pantalla.                          */
/* ------------------------------------------------------------------ */

const TIPOS_MOVIMIENTO = {
  ingreso: "Ingreso",
  egreso: "Egreso",
  transferencia: "Transferencia",
  ajuste: "Ajuste",
};

/** Documento que originó un movimiento de stock (venta, recepción, traslado, salida o devolución). */
function origenDeMovimiento(m) {
  if (m.inventarioId) return { col: "inventarios", id: m.inventarioId, tipo: "inventario", etq: "Toma de inventario" };
  if (m.devolucionId) return { col: "devoluciones", id: m.devolucionId, tipo: "devolucion", etq: "Nota de crédito" };
  if (m.ventaId) return { col: "ventas", id: m.ventaId, tipo: "venta", etq: "Venta" };
  if (m.salidaId) return { col: "salidasProductos", id: m.salidaId, tipo: "salida", etq: "Salida de mercadería" };
  if (m.recepcionId) return { col: "recepciones", id: m.recepcionId, tipo: "recepcion", etq: "Recepción" };
  if (m.remisionId) return { col: "remisiones", id: m.remisionId, tipo: "remision", etq: "Traslado" };
  return null;
}

function MovimientoDocumentoModal({ movimiento, origen, nombreDeposito, onClose }) {
  const [docu, setDocu] = useState(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let vivo = true;
    db.collection(origen.col).doc(origen.id).get()
      .then((d) => {
        if (!vivo) return;
        if (!d.exists) setError("El documento ya no existe.");
        else setDocu({ id: d.id, ...d.data() });
        setCargando(false);
      })
      .catch((err) => {
        console.error(err);
        if (!vivo) return;
        setError(err && err.code === "permission-denied" ? "Tu rol no tiene permiso para ver este documento." : "No se pudo cargar el documento.");
        setCargando(false);
      });
    return () => { vivo = false; };
  }, [origen.col, origen.id]);

  const t = origen.tipo;
  const codigo = docu ? (docu.codigoVenta || docu.codigoDevolucion || docu.codigoSalida || docu.codigoInventario || docu.codigoRecepcion || docu.codigoRemision || "") : "";
  const fechaTxt = docu && docu.fecha && docu.fecha.toDate ? docu.fecha.toDate().toLocaleString("es-PY") : "—";
  const gs = (v) => (v !== null && v !== undefined ? formatoGs(v) : "—");

  const imprimir = async () => {
    try {
      if (t === "venta") await generarComprobanteA4PDF({ venta: docu, nombreDeposito: nombreDeposito(docu.depositoId) });
      else if (t === "devolucion") await generarNotaCreditoPDF({ dev: docu, nombreDeposito: nombreDeposito(docu.depositoId) });
      else if (t === "salida") await generarSalidaProductosPDF({ salida: docu, nombreDeposito: nombreDeposito(docu.depositoId) });
      else if (t === "inventario") await generarInventarioPDF({ inv: docu, modo: "acta" });
    } catch (err) { console.error(err); setError("No se pudo generar el PDF."); }
  };

  let datos = [];
  let columnas = [];
  let filas = [];
  let totalTxt = "";
  if (docu) {
    const items = docu.items || [];
    if (t === "venta") {
      datos = [["Cliente", docu.clienteNombre || "Cliente ocasional"], ["Depósito", nombreDeposito(docu.depositoId)], ["Condición", docu.condicion === "credito" ? "Crédito" : "Contado"], ["Estado", docu.estado === "anulada" ? "Anulada" : "Emitida"], ["Vendedor", docu.vendedorNombre], ["Registrado por", docu.usuarioNombre]];
      columnas = ["Producto", "Cant.", "Precio", "Subtotal"];
      filas = items.map((it) => [it.nombreProducto, it.cantidad, gs(it.precioUnitario), gs(it.subtotal)]);
      totalTxt = `Total: ${gs(docu.total)}${docu.descuento > 0 ? ` (descuento ${gs(docu.descuento)})` : ""}`;
    } else if (t === "devolucion") {
      datos = [["Venta de origen", docu.codigoVenta], ["Cliente", docu.clienteNombre], ["Motivo", docu.motivo], ["Reingresó a", nombreDeposito(docu.depositoId)], ["Registrado por", docu.usuarioNombre]];
      columnas = ["Producto", "Cant.", "Precio", "Subtotal"];
      filas = items.map((it) => [it.nombreProducto, it.cantidad, gs(it.precioUnitario), gs(it.subtotal)]);
      totalTxt = `Total acreditado: ${gs(docu.total)}`;
    } else if (t === "salida") {
      datos = [["Tipo", TIPOS_SALIDA[docu.tipo] || docu.tipo], ["Depósito", nombreDeposito(docu.depositoId)], ["Destinatario", docu.destinatario], ["Motivo", docu.motivo], ["Autorizado por", docu.autorizadoPor], ["Estado", docu.estado === "anulada" ? "Anulada" : "Vigente"], ["Registrado por", docu.usuarioNombre]];
      columnas = ["Producto", "Cant.", "Costo unit.", "Costo total"];
      filas = items.map((it) => [it.nombreProducto, it.cantidad, gs(it.costoUnitario), gs(it.subtotalCosto)]);
      totalTxt = `Total: ${docu.totalUnidades} unidades · ${gs(docu.totalCosto)} al costo`;
    } else if (t === "recepcion") {
      datos = [["Estado", docu.estado === "anulada" ? "Anulada" : "Vigente"], ["Proveedor", docu.proveedorNombre], ["Factura / documento", docu.numeroDocumento], ["Depósito", nombreDeposito(docu.depositoId)], ["Condición", docu.condicion === "credito" ? "Crédito" : "Contado"], ["Orden de compra", docu.codigoOrdenCompra], ["Observaciones", docu.observaciones], ["Registrado por", docu.usuarioNombre]];
      columnas = ["Producto", "Cant.", "Costo unit.", "Subtotal"];
      filas = items.map((it) => [it.nombreProducto, it.cantidad, gs(it.costoUnitario), gs(it.subtotal)]);
      totalTxt = `Total: ${gs(docu.total)}`;
    } else if (t === "inventario") {
      datos = [["Depósito", docu.depositoNombre], ["Estado", docu.estado === "cerrado" ? "Cerrado" : "En conteo"], ["Aprobado por", docu.cerradoPorNombre], ["Observaciones", docu.observaciones]];
      columnas = ["Producto", "Sistema", "Contado", "Diferencia"];
      filas = items.filter((it) => it.diferencia).map((it) => [it.nombreProducto, it.sistema, it.contado, (it.diferencia > 0 ? "+" : "") + it.diferencia]);
      totalTxt = docu.estado === "cerrado" ? `${docu.totalContados} productos contados · ${docu.totalConDiferencia} con diferencia (se listan solo estos)` : "";
    } else if (t === "remision") {
      datos = [["Origen", nombreDeposito(docu.depositoOrigenId)], ["Destino", nombreDeposito(docu.depositoDestinoId)], ["Observaciones", docu.observaciones], ["Registrado por", docu.usuarioNombre]];
      columnas = ["Producto", "Cant."];
      filas = items.map((it) => [it.nombreProducto, it.cantidad]);
    }
  }
  const imprimible = t === "venta" || t === "devolucion" || t === "salida" || (t === "inventario" && docu && docu.estado === "cerrado");

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal">
        <div className="modal-header">
          <h3>{origen.etq}{codigo ? ` ${codigo}` : ""}</h3>
          <button type="button" className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          {cargando ? <p>Cargando...</p> : error && !docu ? <div className="form-error">{error}</div> : docu ? (
            <div>
              <p style={{ fontSize: 13, margin: "0 0 10px", lineHeight: 1.6 }}>
                <strong>Fecha:</strong> {fechaTxt}<br />
                {datos.filter(([, v]) => v).map(([k, v]) => <React.Fragment key={k}><strong>{k}:</strong> {v}<br /></React.Fragment>)}
              </p>
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr>{columnas.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                  <tbody>
                    {filas.map((f, i) => <tr key={i}>{f.map((c, j) => <td key={j} style={j === 0 ? { whiteSpace: "normal" } : undefined}>{c}</td>)}</tr>)}
                  </tbody>
                </table>
              </div>
              {totalTxt ? <p style={{ fontWeight: 600 }}>{totalTxt}</p> : null}
              <p style={{ fontSize: 12, color: "var(--color-text-soft)", margin: 0 }}>Movimiento {movimiento.codigoMovimiento}: {TIPOS_MOVIMIENTO[movimiento.tipo] || movimiento.tipo} de {movimiento.cantidad} unidad(es).</p>
              {error ? <div className="form-error" style={{ marginTop: 8 }}>{error}</div> : null}
            </div>
          ) : null}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" style={{ width: "auto" }} onClick={onClose}>Cerrar</button>
          {docu && imprimible ? <button type="button" className="btn btn-primary" style={{ width: "auto" }} onClick={imprimir}>Imprimir A4 (PDF)</button> : null}
        </div>
      </div>
    </div>
  );
}

function MovimientoStockPage() {
  const [movimientos, setMovimientos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroProductoId, setFiltroProductoId] = useState("");
  const [verMov, setVerMov] = useState(null);

  const productos = useColeccionSimple("productos");
  const depositos = useColeccionSimple("depositos");

  useEffect(() => {
    const unsub = db.collection("movimientosStock").orderBy("fecha", "desc").limit(300).onSnapshot(
      (snap) => {
        setMovimientos(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => { console.error(err); setLoading(false); }
    );
    return () => unsub();
  }, []);

  const nombreProducto = (id) => (productos.find((p) => p.id === id) || {}).nombre || "—";
  const nombreDeposito = (id) => (depositos.find((d) => d.id === id) || {}).nombre || "—";

  const movimientosFiltrados = movimientos.filter((m) => {
    if (filtroTipo && m.tipo !== filtroTipo) return false;
    if (filtroProductoId && m.productoId !== filtroProductoId) return false;
    return true;
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Movimientos de stock</h1>
          <p>Historial de auditoría — de solo lectura. Cada fila queda registrada para siempre; para corregir algo se hace un traslado o ajuste nuevo, nunca se edita el histórico.</p>
        </div>
      </div>

      <div className="card">
        <div className="card-body" style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <div className="field" style={{ marginBottom: 0, minWidth: 180 }}>
            <label>Tipo</label>
            <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)}>
              <option value="">Todos</option>
              {Object.entries(TIPOS_MOVIMIENTO).map(([k, label]) => (
                <option key={k} value={k}>{label}</option>
              ))}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0, minWidth: 260, flex: 1 }}>
            <label>Producto</label>
            {filtroProductoId ? (
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span style={{ fontSize: 13 }}>{nombreProducto(filtroProductoId)}</span>
                <button type="button" className="icon-btn" onClick={() => setFiltroProductoId("")}>Quitar filtro</button>
              </div>
            ) : (
              <ProductoPicker productos={productos} value={filtroProductoId} onChange={setFiltroProductoId} placeholder="Filtrar por producto..." />
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Código</th>
                <th>Fecha</th>
                <th>Tipo</th>
                <th>Producto</th>
                <th>Origen</th>
                <th>Destino</th>
                <th>Cantidad</th>
                <th>Usuario</th>
                <th>Observación</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={10}>Cargando...</td></tr>
              ) : movimientosFiltrados.length === 0 ? (
                <tr><td colSpan={10} style={{ color: "var(--color-text-soft)" }}>
                  No hay movimientos {filtroTipo || filtroProductoId ? "con ese filtro" : "registrados todavía"}.
                </td></tr>
              ) : movimientosFiltrados.map((m) => (
                <tr key={m.id}>
                  <td>{m.codigoMovimiento}</td>
                  <td>{m.fecha && m.fecha.toDate ? m.fecha.toDate().toLocaleString("es-PY") : "—"}</td>
                  <td>{TIPOS_MOVIMIENTO[m.tipo] || m.tipo}</td>
                  <td>{nombreProducto(m.productoId)}</td>
                  <td>{m.depositoOrigenId ? nombreDeposito(m.depositoOrigenId) : "—"}</td>
                  <td>{m.depositoDestinoId ? nombreDeposito(m.depositoDestinoId) : "—"}</td>
                  <td>{m.cantidad}</td>
                  <td>{m.usuarioNombre || "—"}</td>
                  <td>{m.motivo || "—"}</td>
                  <td>{origenDeMovimiento(m) ? <button type="button" className="icon-btn" onClick={() => setVerMov(m)}>Ver</button> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {verMov ? <MovimientoDocumentoModal movimiento={verMov} origen={origenDeMovimiento(verMov)} nombreDeposito={nombreDeposito} onClose={() => setVerMov(null)} /> : null}
    </div>
  );
}


/* ------------------------------------------------------------------ */
/* Configuración · Empresa y sucursales                                 */
/* ------------------------------------------------------------------ */

function ConfiguracionPage() {
  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Empresa y sucursales</h1>
          <p>Datos que aparecen en la barra superior y, más adelante, en comprobantes e informes.</p>
        </div>
      </div>
      <EmpresaCard />
      <SucursalesCard />
    </div>
  );
}

function EmpresaCard() {
  const [nombre, setNombre] = useState("");
  const [datos, setDatos] = useState({ empresaRuc: "", empresaTelefono: "", empresaEmail: "", empresaCiudad: "" });
  const [logoDataUrl, setLogoDataUrl] = useState(""); // logo ya guardado en Firestore
  const [logoPreview, setLogoPreview] = useState(""); // logo recién elegido, sin guardar
  const [logoError, setLogoError] = useState("");
  const [quitarLogo, setQuitarLogo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const unsub = db.collection("configuracion").doc("general").onSnapshot((doc) => {
      const d = doc.exists ? doc.data() : {};
      setNombre(d.empresaNombre || "");
      setDatos({
        empresaRuc: d.empresaRuc || "", empresaTelefono: d.empresaTelefono || "",
        empresaEmail: d.empresaEmail || "", empresaCiudad: d.empresaCiudad || "",
      });
      setLogoDataUrl(d.logoDataUrl || "");
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(""), 2400); };

  const handleFileChange = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setLogoError("");
    try {
      const dataUrl = await redimensionarImagenADataUrl(file);
      setLogoPreview(dataUrl);
      setQuitarLogo(false);
    } catch (err) {
      setLogoError(err.message);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        empresaNombre: nombre.trim(),
        empresaRuc: datos.empresaRuc.trim(),
        empresaTelefono: datos.empresaTelefono.trim(),
        empresaEmail: datos.empresaEmail.trim(),
        empresaCiudad: datos.empresaCiudad.trim(),
      };
      if (logoPreview) {
        payload.logoDataUrl = logoPreview;
      } else if (quitarLogo) {
        payload.logoDataUrl = firebase.firestore.FieldValue.delete();
      }
      await db.collection("configuracion").doc("general").set(payload, { merge: true });
      setLogoPreview("");
      setQuitarLogo(false);
      showToast("Empresa actualizada.");
    } catch (err) {
      console.error(err);
      showToast("No se pudo guardar. Revisá los permisos.");
    } finally {
      setSaving(false);
    }
  };

  const logoAMostrar = logoPreview || (!quitarLogo ? logoDataUrl : "");

  return (
    <div className="card">
      <div className="card-header"><h3>Empresa</h3></div>
      <div className="card-body">
        {loading ? (
          <p style={{ color: "var(--color-text-soft)", fontSize: 13 }}>Cargando...</p>
        ) : (
          <form onSubmit={handleSubmit} style={{ maxWidth: 360 }}>
            <div className="field">
              <label>Nombre de la empresa</label>
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} required />
            </div>
            <div className="field">
              <label>RUC (opcional, se imprime en el comprobante)</label>
              <input value={datos.empresaRuc} onChange={(e) => setDatos({ ...datos, empresaRuc: e.target.value })} placeholder="Ej: 80012345-6" />
            </div>
            <div className="field">
              <label>Ciudad</label>
              <input value={datos.empresaCiudad} onChange={(e) => setDatos({ ...datos, empresaCiudad: e.target.value })} />
            </div>
            <div className="field">
              <label>Teléfono</label>
              <input value={datos.empresaTelefono} onChange={(e) => setDatos({ ...datos, empresaTelefono: e.target.value })} />
            </div>
            <div className="field">
              <label>Correo electrónico</label>
              <input value={datos.empresaEmail} onChange={(e) => setDatos({ ...datos, empresaEmail: e.target.value })} />
            </div>

            <div className="field">
              <label>Logo (PNG o JPG)</label>
              {logoAMostrar ? (
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
                  <img
                    src={logoAMostrar}
                    alt="Logo de la empresa"
                    style={{ maxHeight: 56, maxWidth: 160, objectFit: "contain", border: "1px solid var(--color-border)", borderRadius: "var(--radius)", padding: 4 }}
                  />
                  <button
                    type="button" className="icon-btn"
                    onClick={() => { setLogoPreview(""); setQuitarLogo(true); }}
                  >
                    Quitar logo
                  </button>
                </div>
              ) : (
                <p style={{ fontSize: 12, color: "var(--color-text-soft)", marginTop: 0 }}>
                  Todavía no hay un logo cargado. Se usa el nombre de la empresa como texto.
                </p>
              )}
              <input type="file" accept="image/png,image/jpeg" onChange={handleFileChange} />
              {logoError ? <div className="form-error" style={{ marginTop: 8 }}>{logoError}</div> : null}
              <p style={{ fontSize: 11.5, color: "var(--color-text-faint)", marginTop: 6 }}>
                Se redimensiona automáticamente a un tamaño chico (para la
                barra lateral y la pantalla de login); no hace falta que la
                imagen original esté optimizada.
              </p>
            </div>

            <button className="btn btn-primary" style={{ width: "auto" }} type="submit" disabled={saving}>
              {saving ? "Guardando..." : "Guardar"}
            </button>
          </form>
        )}
      </div>
      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

function SucursalesCard() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const unsub = db.collection("sucursales").orderBy("nombre").onSnapshot((snap) => {
      setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(""), 2600); };

  const handleSave = async (data) => {
    try {
      const { id, ...rest } = data;
      if (id) {
        await db.collection("sucursales").doc(id).update(rest);
      } else {
        await db.collection("sucursales").add({
          ...rest,
          activo: true,
          creadoEn: firebase.firestore.FieldValue.serverTimestamp(),
        });
      }
      // Si esta sucursal quedó marcada como predeterminada, desmarcar las demás.
      if (rest.predeterminada) {
        const batch = db.batch();
        const otras = await db.collection("sucursales").get();
        otras.docs.forEach((d) => {
          if (d.id !== id) batch.update(d.ref, { predeterminada: false });
        });
        await batch.commit();
      }
      showToast("Sucursal guardada.");
      setEditing(null);
    } catch (err) {
      console.error(err);
      showToast("No se pudo guardar. Revisá los permisos.");
    }
  };

  const toggleActivo = async (item) => {
    try {
      await db.collection("sucursales").doc(item.id).update({ activo: !item.activo });
    } catch (err) {
      console.error(err);
      showToast("No se pudo cambiar el estado.");
    }
  };

  return (
    <div className="card">
      <div className="card-header">
        <h3>Sucursales</h3>
        <button className="btn btn-primary" style={{ width: "auto" }} onClick={() => setEditing({})}>
          + Nueva
        </button>
      </div>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr><th>Nombre</th><th>Dirección</th><th>Predeterminada</th><th>Estado</th><th></th></tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5}>Cargando...</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={5} style={{ color: "var(--color-text-soft)" }}>
                Todavía no hay sucursales. Usá "+ Nueva" para crear la primera (por ejemplo, "Casa Central").
              </td></tr>
            ) : items.map((s) => (
              <tr key={s.id}>
                <td>{s.nombre}</td>
                <td>{s.direccion || "—"}</td>
                <td>{s.predeterminada ? "Sí" : ""}</td>
                <td>
                  <span className={"status-pill " + (s.activo ? "active" : "inactive")}>
                    {s.activo ? "Activa" : "Inactiva"}
                  </span>
                </td>
                <td>
                  <div className="row-actions">
                    <button className="icon-btn" onClick={() => setEditing(s)}>Editar</button>
                    <button className="icon-btn" onClick={() => toggleActivo(s)}>
                      {s.activo ? "Desactivar" : "Activar"}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing !== null ? (
        <SucursalFormModal initial={editing} onClose={() => setEditing(null)} onSave={handleSave} />
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

function SucursalFormModal({ initial, onClose, onSave }) {
  const [nombre, setNombre] = useState(initial.nombre || "");
  const [direccion, setDireccion] = useState(initial.direccion || "");
  const [predeterminada, setPredeterminada] = useState(initial.predeterminada || false);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    await onSave({ id: initial.id, nombre, direccion, predeterminada });
    setSaving(false);
  };

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal">
        <form onSubmit={handleSubmit}>
          <div className="modal-header">
            <h3>{initial.id ? "Editar sucursal" : "Nueva sucursal"}</h3>
            <button type="button" className="modal-close" onClick={onClose}>×</button>
          </div>
          <div className="modal-body">
            <div className="field">
              <label>Nombre</label>
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} required />
            </div>
            <div className="field">
              <label>Dirección (opcional)</label>
              <input value={direccion} onChange={(e) => setDireccion(e.target.value)} />
            </div>
            <div className="field">
              <label>
                <input
                  type="checkbox" checked={predeterminada}
                  onChange={(e) => setPredeterminada(e.target.checked)}
                  style={{ width: "auto", marginRight: 8 }}
                />
                Usar como sucursal predeterminada (se muestra en la barra superior)
              </label>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" style={{ width: "auto" }} disabled={saving}>
              {saving ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Seguridad · Usuarios                                                 */
/* ------------------------------------------------------------------ */

/**
 * Crea un usuario nuevo en Firebase Authentication SIN cerrar la sesión
 * del admin que está logueado. Truco estándar para apps sin backend:
 * se abre una instancia secundaria de Firebase (con la misma config),
 * se crea el usuario ahí, y se la descarta. El documento en Firestore
 * se escribe con la sesión PRINCIPAL (la del admin), así que respeta
 * firestore.rules normalmente.
 */
async function crearUsuarioConAuth({ email, password, nombre, rol }) {
  const secondaryApp = firebase.initializeApp(firebaseConfig, "Secondary-" + Date.now());
  try {
    const cred = await secondaryApp.auth().createUserWithEmailAndPassword(email.trim(), password);
    const uid = cred.user.uid;
    await secondaryApp.auth().signOut();
    await db.collection("usuarios").doc(uid).set({
      nombre: nombre.trim(),
      email: email.trim(),
      rol,
      activo: true,
      creadoEn: firebase.firestore.FieldValue.serverTimestamp(),
    });
    return uid;
  } finally {
    await secondaryApp.delete();
  }
}

/* ------------------------------------------------------------------ */
/* Seguridad · Roles y permisos (v0.24.0)                               */
/* Pantalla de consulta: muestra qué módulos ve cada rol y qué acciones */
/* sensibles puede hacer, leyendo la misma matriz que usa el menú.      */
/* ------------------------------------------------------------------ */

const ROLES_INFO = {
  admin: { label: "Administrador", desc: "Acceso total, incluida la gestión de usuarios y la configuración del sistema." },
  gerencia: { label: "Gerencia", desc: "Opera todo el negocio, anula operaciones y ve los informes. No gestiona usuarios ni configuración." },
  compras: { label: "Compras", desc: "Proveedores, órdenes de compra, recepción de mercadería y maestro de productos." },
  cajero: { label: "Cajero", desc: "Punto de venta, ventas y clientes. Puede aplicar descuentos." },
  vendedor: { label: "Vendedor", desc: "Punto de venta y clientes; consulta el stock." },
  deposito: { label: "Depósito", desc: "Stock, traslados, recepción de mercadería y ajustes de inventario." },
  finanzas: { label: "Finanzas", desc: "Cuentas a cobrar, pagos a proveedores, bancos y conciliación." },
};

const ETIQUETAS_ACCIONES = {
  "stock.ajustar": "Ajustar stock",
  "stock.aprobar_perdida": "Aprobar pérdidas de stock",
  "stock.cerrar_inventario": "Aprobar y cerrar tomas de inventario (ajusta el stock)",
  "stock.anular_salida": "Anular salidas de mercadería (obsequios y probadores)",
  "compras.aprobar_oc": "Aprobar órdenes de compra",
  "compras.anular_recepcion": "Anular recepciones de mercadería",
  "pos.descuento": "Aplicar descuentos en el punto de venta",
  "pos.anular_venta": "Anular ventas",
  "pos.devolver": "Registrar devoluciones y notas de crédito",
  "finanzas.conciliar": "Conciliar movimientos bancarios",
  "finanzas.anular_cobro": "Anular cobros a clientes",
  "finanzas.anular_pago": "Anular pagos a proveedores",
  "facturacion.vendedores": "Ver vendedores y comisiones",
  "seguridad.gestionar_usuarios": "Gestionar usuarios",
};

function RolesPermisosPage({ currentRole, empresaNombre, logoDataUrl }) {
  const [usuarios, setUsuarios] = useState([]);
  useEffect(() => {
    const unsub = db.collection("usuarios").onSnapshot(
      (snap) => setUsuarios(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error(err)
    );
    return () => unsub();
  }, []);

  const roles = Object.values(ROLES);
  const modulos = MENU.map((m) => ({ key: m.key, label: m.label })).filter((m) => MODULE_ACCESS[m.key] !== undefined);
  const acciones = Object.keys(ACTION_ACCESS);
  const tiene = (permitidos, rol) => permitidos === "*" || (permitidos || []).includes(rol);
  const activosDe = (rol) => usuarios.filter((u) => u.rol === rol && u.activo !== false);
  const sinRol = usuarios.filter((u) => u.activo !== false && !roles.includes(u.rol));

  const columnas = [{ key: "permiso", label: "Permiso", tipo: "txt" }, ...roles.map((r) => ({ key: r, label: (ROLES_INFO[r] || { label: r }).label, tipo: "txt" }))];
  const filasModulos = modulos.map((m) => {
    const f = { permiso: m.label };
    roles.forEach((r) => { f[r] = tiene(MODULE_ACCESS[m.key], r) ? "Sí" : ""; });
    return f;
  });
  const filasAcciones = acciones.map((a) => {
    const f = { permiso: ETIQUETAS_ACCIONES[a] || a };
    roles.forEach((r) => { f[r] = tiene(ACTION_ACCESS[a], r) ? "Sí" : ""; });
    return f;
  });
  const exportar = (formato) => {
    const filas = [
      { permiso: "MÓDULOS (acceso al menú)" }, ...filasModulos,
      { permiso: "ACCIONES (botones y operaciones sensibles)" }, ...filasAcciones,
    ];
    const args = { nombreArchivo: `roles-y-permisos_${isoLocal(new Date())}`, columnas, filas };
    if (formato === "excel") exportarReporteExcel({ ...args, hoja: "Permisos" });
    else exportarReportePDF({ ...args, titulo: "Roles y permisos", subtitulo: "Matriz vigente del sistema", empresaNombre, logoDataUrl, horizontal: true });
  };

  const celda = (ok) => (
    <td style={{ textAlign: "center", color: ok ? "var(--color-success, #2e7d32)" : "var(--color-text-faint)", fontWeight: ok ? 700 : 400 }}>{ok ? "✓" : "—"}</td>
  );
  const cabecera = (
    <tr>
      <th>Permiso</th>
      {roles.map((r) => (
        <th key={r} style={{ textAlign: "center" }}>
          {(ROLES_INFO[r] || { label: r }).label}{r === currentRole ? <div style={{ fontSize: 10, color: "var(--color-accent)" }}>tu rol</div> : null}
        </th>
      ))}
    </tr>
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Roles y permisos</h1>
          <p>Qué módulos ve cada rol y qué operaciones sensibles puede hacer. Es una pantalla de consulta: los permisos se definen en el sistema y se validan en las reglas de la base de datos. El rol de cada persona se asigna en Seguridad → Usuarios.</p>
        </div>
        <ReporteAcciones onExcel={() => exportar("excel")} onPdf={() => exportar("pdf")} />
      </div>

      <div className="card">
        <div className="card-header"><h3>Roles</h3></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Rol</th><th>Qué hace</th><th>Usuarios activos</th></tr></thead>
            <tbody>
              {roles.map((r) => (
                <tr key={r}>
                  <td><strong>{(ROLES_INFO[r] || { label: r }).label}</strong><div style={{ fontSize: 11.5, color: "var(--color-text-soft)" }}>{r}</div></td>
                  <td style={{ whiteSpace: "normal", minWidth: 280, maxWidth: 420 }}>{(ROLES_INFO[r] || { desc: "" }).desc}</td>
                  <td style={{ whiteSpace: "normal", minWidth: 180 }}>{activosDe(r).length === 0 ? <span style={{ color: "var(--color-text-soft)" }}>Ninguno</span> : activosDe(r).map((u) => u.nombre || u.email).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {sinRol.length > 0 ? (
          <div className="card-body" style={{ fontSize: 12.5, color: "var(--color-danger)" }}>
            Usuarios activos sin un rol válido (no ven ningún módulo): {sinRol.map((u) => u.nombre || u.email).join(", ")}.
          </div>
        ) : null}
      </div>

      <div className="card">
        <div className="card-header"><h3>Acceso a módulos</h3></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>{cabecera}</thead>
            <tbody>
              {modulos.map((m) => (
                <tr key={m.key}><td>{m.label}</td>{roles.map((r) => <React.Fragment key={r}>{celda(tiene(MODULE_ACCESS[m.key], r))}</React.Fragment>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-header"><h3>Acciones sensibles</h3></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>{cabecera}</thead>
            <tbody>
              {acciones.map((a) => (
                <tr key={a}><td>{ETIQUETAS_ACCIONES[a] || a}</td>{roles.map((r) => <React.Fragment key={r}>{celda(tiene(ACTION_ACCESS[a], r))}</React.Fragment>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card-body" style={{ fontSize: 12, color: "var(--color-text-soft)" }}>
          El resto de las operaciones (crear productos, registrar compras, cobrar, etc.) dependen del acceso al módulo y de las reglas de la base de datos de cada colección.
        </div>
      </div>
    </div>
  );
}

function UsuariosPage({ currentUid }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const unsub = db.collection("usuarios").onSnapshot((snap) => {
      setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(""), 2600); };

  const handleSave = async (data) => {
    try {
      const { id, ...rest } = data;
      await db.collection("usuarios").doc(id).update(rest);
      showToast("Usuario actualizado.");
      setEditing(null);
    } catch (err) {
      console.error(err);
      showToast("No se pudo guardar. Revisá los permisos.");
    }
  };

  const handleCreate = async (data) => {
    await crearUsuarioConAuth(data);
    showToast(`Usuario creado. Compartile el correo y la contraseña a ${data.nombre}.`);
    setCreating(false);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Usuarios</h1>
          <p>
            Creá cuentas nuevas del equipo acá mismo — se registran en
            Firebase Authentication y en Firestore en un solo paso.
          </p>
        </div>
        <button className="btn btn-primary" style={{ width: "auto" }} onClick={() => setCreating(true)}>
          + Nuevo
        </button>
      </div>

      <div className="card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Estado</th><th></th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5}>Cargando...</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={5} style={{ color: "var(--color-text-soft)" }}>
                  Todavía no hay usuarios cargados en Firestore.
                </td></tr>
              ) : items.map((u) => (
                <tr key={u.id}>
                  <td>{u.nombre || "—"}{u.id === currentUid ? " (vos)" : ""}</td>
                  <td>{u.email || "—"}</td>
                  <td>{u.rol || "sin rol"}</td>
                  <td>
                    <span className={"status-pill " + (u.activo !== false ? "active" : "inactive")}>
                      {u.activo !== false ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button className="icon-btn" onClick={() => setEditing(u)}>Editar</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing ? (
        <UsuarioFormModal
          initial={editing}
          onClose={() => setEditing(null)}
          onSave={handleSave}
        />
      ) : null}

      {creating ? (
        <NuevoUsuarioModal
          onClose={() => setCreating(false)}
          onCreate={handleCreate}
        />
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

function NuevoUsuarioModal({ onClose, onCreate }) {
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rol, setRol] = useState(ROLES.VENDEDOR);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("La contraseña debe tener al menos 6 caracteres.");
      return;
    }
    setSaving(true);
    try {
      await onCreate({ nombre, email, password, rol });
    } catch (err) {
      console.error(err);
      setError(traduceErrorAuth(err.code));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal">
        <form onSubmit={handleSubmit}>
          <div className="modal-header">
            <h3>Nuevo usuario</h3>
            <button type="button" className="modal-close" onClick={onClose}>×</button>
          </div>
          <div className="modal-body">
            {error ? <div className="form-error">{error}</div> : null}
            <div className="field">
              <label>Nombre</label>
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} required />
            </div>
            <div className="field">
              <label>Correo electrónico</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="field">
              <label>Contraseña inicial</label>
              <input
                type="text" value={password} onChange={(e) => setPassword(e.target.value)}
                placeholder="mínimo 6 caracteres" required
              />
            </div>
            <div className="field">
              <label>Rol</label>
              <select value={rol} onChange={(e) => setRol(e.target.value)}>
                {Object.values(ROLES).map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <p style={{ fontSize: 12, color: "var(--color-text-soft)" }}>
              Después de crearlo, compartile el correo y esta contraseña por
              un canal seguro. Todavía no hay una pantalla de "cambiar mi
              contraseña" — quedará para una próxima entrega.
            </p>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" style={{ width: "auto" }} disabled={saving}>
              {saving ? "Creando..." : "Crear usuario"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function UsuarioFormModal({ initial, onClose, onSave }) {
  const [nombre, setNombre] = useState(initial.nombre || "");
  const [rol, setRol] = useState(initial.rol || ROLES.VENDEDOR);
  const [activo, setActivo] = useState(initial.activo !== false);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    await onSave({ id: initial.id, nombre, rol, activo });
    setSaving(false);
  };

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal">
        <form onSubmit={handleSubmit}>
          <div className="modal-header">
            <h3>Editar usuario</h3>
            <button type="button" className="modal-close" onClick={onClose}>×</button>
          </div>
          <div className="modal-body">
            <div className="field">
              <label>Nombre</label>
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} required />
            </div>
            <div className="field">
              <label>Rol</label>
              <select value={rol} onChange={(e) => setRol(e.target.value)}>
                {Object.values(ROLES).map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div className="field">
              <label>
                <input
                  type="checkbox" checked={activo}
                  onChange={(e) => setActivo(e.target.checked)}
                  style={{ width: "auto", marginRight: 8 }}
                />
                Usuario activo
              </label>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" style={{ width: "auto" }} disabled={saving}>
              {saving ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Router de contenido                                                  */
/* ------------------------------------------------------------------ */

function PageContent({ moduleKey, pageKey, currentUid, currentUserName, role, empresaNombre, logoDataUrl }) {
  if (moduleKey === "inicio") return <Dashboard />;

  const moduleDef = MENU.find((m) => m.key === moduleKey);
  if (moduleDef?.notActivated) return <ModuloNoActivado label={moduleDef.label} />;

  if (moduleKey === "compras" && pageKey === "proveedores") {
    return (
      <MaestroCRUD
        collectionName="proveedores"
        title="Proveedores"
        description="Maestro de proveedores. Se usa en la recepción de mercadería y, más adelante, en órdenes de compra y cuentas a pagar."
        fields={[
          { name: "nombre", label: "Razón social / Nombre", required: true },
          { name: "ruc", label: "RUC" },
          { name: "telefono", label: "Teléfono" },
          { name: "email", label: "Email" },
          { name: "direccion", label: "Dirección" },
          { name: "condicionesPago", label: "Condiciones de pago" },
        ]}
      />
    );
  }

  if (moduleKey === "informes" && pageKey === "informe-ventas") {
    return <InformeVentasPage empresaNombre={empresaNombre} logoDataUrl={logoDataUrl} />;
  }
  if (moduleKey === "informes" && pageKey === "informe-stock") {
    return <InformeStockPage empresaNombre={empresaNombre} logoDataUrl={logoDataUrl} />;
  }
  if (moduleKey === "informes" && pageKey === "informe-compras") {
    return <InformeComprasPage empresaNombre={empresaNombre} logoDataUrl={logoDataUrl} />;
  }

  if (moduleKey === "finanzas" && pageKey === "bancos") {
    return <BancosPage currentUid={currentUid} currentUserName={currentUserName} role={role} empresaNombre={empresaNombre} logoDataUrl={logoDataUrl} />;
  }
  if (moduleKey === "finanzas" && pageKey === "pagos") {
    return <PagosProveedoresPage currentUid={currentUid} currentUserName={currentUserName} role={role} />;
  }

  if (moduleKey === "finanzas" && pageKey === "cuentas-cobrar") {
    return <CuentasCobrarPage currentUid={currentUid} currentUserName={currentUserName} role={role} />;
  }

  if (moduleKey === "facturacion" && pageKey === "pos") {
    return (
      <PuntoVentaPage
        currentUid={currentUid} currentUserName={currentUserName} role={role}
        empresaNombre={empresaNombre} logoDataUrl={logoDataUrl}
      />
    );
  }

  if (moduleKey === "facturacion" && pageKey === "ventas") {
    return <VentasPage empresaNombre={empresaNombre} logoDataUrl={logoDataUrl} role={role} currentUid={currentUid} currentUserName={currentUserName} />;
  }

  if (moduleKey === "facturacion" && pageKey === "devoluciones") {
    return <DevolucionesPage currentUid={currentUid} currentUserName={currentUserName} role={role} />;
  }

  if (moduleKey === "facturacion" && pageKey === "vendedores") {
    return <VendedoresPage role={role} empresaNombre={empresaNombre} logoDataUrl={logoDataUrl} />;
  }

  if (moduleKey === "facturacion" && pageKey === "clientes") {
    return (
      <MaestroCRUD
        collectionName="clientes"
        title="Clientes"
        description="Maestro de clientes. Se usa en el punto de venta (ventas a crédito y datos del comprobante) y, más adelante, en la factura electrónica."
        fields={[
          { name: "nombre", label: "Nombre / Razón social", required: true },
          { name: "ruc", label: "RUC / C.I." },
          { name: "tipoCliente", label: "Tipo de cliente (define su precio)", options: TIPOS_CLIENTE, default: "final" },
          { name: "telefono", label: "Teléfono" },
          { name: "email", label: "Email" },
          { name: "direccion", label: "Dirección" },
        ]}
      />
    );
  }

  if (moduleKey === "compras" && pageKey === "ordenes-compra") {
    return <OrdenesCompraPage currentUid={currentUid} currentUserName={currentUserName} />;
  }

  if (moduleKey === "compras" && pageKey === "recepcion") {
    return <RecepcionMercaderiaPage currentUid={currentUid} currentUserName={currentUserName} role={role} />;
  }

  if (moduleKey === "stock" && pageKey === "salidas") {
    return <SalidasProductosPage currentUid={currentUid} currentUserName={currentUserName} role={role} />;
  }
  if (moduleKey === "stock" && pageKey === "traslados") {
    return <TrasladoMercaderiaPage currentUid={currentUid} currentUserName={currentUserName} />;
  }

  if (moduleKey === "stock" && pageKey === "inventario") {
    return <TomaInventarioPage currentUid={currentUid} currentUserName={currentUserName} role={role} />;
  }
  if (moduleKey === "stock" && pageKey === "movimientos") {
    return <MovimientoStockPage />;
  }

  if (moduleKey === "stock" && pageKey === "marcas") {
    return (
      <MaestroCRUD
        collectionName="marcas"
        title="Marcas"
        description="Maestro de marcas de producto. Se usa en la ficha de producto y en los informes por marca."
        fields={[{ name: "nombre", label: "Nombre", required: true }]}
      />
    );
  }

  if (moduleKey === "stock" && pageKey === "lineas") {
    return (
      <MaestroCRUD
        collectionName="lineas"
        title="Líneas"
        description="Maestro de líneas de producto (por ejemplo, dentro de una marca: línea femenina, masculina, infantil)."
        fields={[{ name: "nombre", label: "Nombre", required: true }]}
      />
    );
  }

  if (moduleKey === "stock" && pageKey === "categorias") {
    return (
      <MaestroCRUD
        collectionName="categorias"
        title="Categorías"
        description="Maestro de categorías de producto (por ejemplo: perfumería, cuidado corporal, cabello)."
        fields={[{ name: "nombre", label: "Nombre", required: true }]}
      />
    );
  }

  if (moduleKey === "stock" && pageKey === "depositos") {
    return (
      <MaestroCRUD
        collectionName="depositos"
        title="Depósitos"
        description="Ubicaciones físicas donde se guarda stock (casa central, sucursales, depósito externo, etc.)."
        fields={[
          { name: "nombre", label: "Nombre", required: true },
          { name: "direccion", label: "Dirección" },
        ]}
      />
    );
  }

  if (moduleKey === "stock" && pageKey === "productos") {
    return <ProductosPage empresaNombre={empresaNombre} logoDataUrl={logoDataUrl} />;
  }

  if (moduleKey === "seguridad" && pageKey === "roles") {
    return <RolesPermisosPage currentRole={role} empresaNombre={empresaNombre} logoDataUrl={logoDataUrl} />;
  }

  if (moduleKey === "seguridad" && pageKey === "usuarios") {
    return <UsuariosPage currentUid={currentUid} />;
  }

  if (moduleKey === "seguridad" && pageKey === "precios") {
    return <PreciosConfigPage />;
  }

  if (moduleKey === "seguridad" && pageKey === "configuracion") {
    return <ConfiguracionPage />;
  }

  const pageDef = ALL_PAGE_LABELS.find((p) => p.moduleKey === moduleKey && p.key === pageKey);
  return (
    <ModuloEnConstruccion
      label={pageDef ? pageDef.label : moduleDef ? moduleDef.label : "Página"}
      moduleLabel={moduleDef ? moduleDef.label : ""}
    />
  );
}

/* ------------------------------------------------------------------ */
/* AppShell                                                             */
/* ------------------------------------------------------------------ */

function AppShell({ firebaseUser }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [activeModule, setActiveModule] = useState("inicio");
  const [activePage, setActivePage] = useState(null);
  const [userDoc, setUserDoc] = useState(null);
  const [userDocLoading, setUserDocLoading] = useState(true);
  const [empresaNombre, setEmpresaNombre] = useState("");
  const [logoDataUrl, setLogoDataUrl] = useState("");
  const [sucursalNombre, setSucursalNombre] = useState("");

  useEffect(() => {
    const unsub = db.collection("usuarios").doc(firebaseUser.uid).onSnapshot(
      (doc) => {
        setUserDoc(doc.exists ? doc.data() : null);
        setUserDocLoading(false);
      },
      () => setUserDocLoading(false)
    );
    return () => unsub();
  }, [firebaseUser.uid]);

  useEffect(() => {
    const unsub = db.collection("configuracion").doc("general").onSnapshot((doc) => {
      setEmpresaNombre(doc.exists ? (doc.data().empresaNombre || "") : "");
      setLogoDataUrl(doc.exists ? (doc.data().logoDataUrl || "") : "");
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = db.collection("sucursales")
      .where("predeterminada", "==", true)
      .limit(1)
      .onSnapshot((snap) => {
        setSucursalNombre(snap.empty ? "" : snap.docs[0].data().nombre || "");
      });
    return () => unsub();
  }, []);

  const handleNavigate = useCallback((moduleKey, pageKey) => {
    setActiveModule(moduleKey);
    setActivePage(pageKey);
  }, []);

  const handleLogout = () => auth.signOut();

  if (userDocLoading) {
    return <div style={{ padding: 40 }}>Cargando perfil de usuario...</div>;
  }

  if (!userDoc) {
    return (
      <div className="login-screen">
        <div className="login-card">
          <div className="login-brand">Cuenta sin perfil</div>
          <div className="login-sub">
            Tu usuario de Firebase Authentication existe, pero no tiene un
            documento en la colección <code>usuarios</code>. Pedile al
            administrador que lo cree con tu UID: <code>{firebaseUser.uid}</code>.
          </div>
          <button className="btn btn-secondary" onClick={handleLogout} style={{ width: "100%" }}>
            Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  const role = userDoc.rol;

  return (
    <div className={"shell" + (collapsed ? " collapsed" : "") + (mobileNavOpen ? " mobile-nav-open" : "")}>
      <div className="mobile-nav-backdrop" onClick={() => setMobileNavOpen(false)} />
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
        activeModule={activeModule}
        activePage={activePage}
        onNavigate={handleNavigate}
        role={role}
        empresaNombre={empresaNombre}
        logoDataUrl={logoDataUrl}
        onCloseMobile={() => setMobileNavOpen(false)}
      />
      <div className="main-panel">
        <Topbar
          userDoc={userDoc}
          firebaseUser={firebaseUser}
          onLogout={handleLogout}
          empresaNombre={empresaNombre}
          sucursalNombre={sucursalNombre}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />
        <main className="content">
          <PageContent
            moduleKey={activeModule}
            pageKey={activePage}
            currentUid={firebaseUser.uid}
            currentUserName={userDoc?.nombre || firebaseUser.email}
            role={role}
            empresaNombre={empresaNombre}
            logoDataUrl={logoDataUrl}
          />
        </main>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Raíz de la aplicación                                                */
/* ------------------------------------------------------------------ */

function App() {
  const [firebaseUser, setFirebaseUser] = useState(undefined); // undefined = cargando

  useEffect(() => {
    const unsub = auth.onAuthStateChanged((user) => setFirebaseUser(user));
    return () => unsub();
  }, []);

  if (firebaseUser === undefined) {
    return <div style={{ padding: 40 }}>Cargando...</div>;
  }

  if (!firebaseUser) {
    return <LoginScreen />;
  }

  return <AppShell firebaseUser={firebaseUser} />;
}

/* v0.28.1 — Tablas que entran en pantalla: las celdas con texto largo (nombres de
   producto, observaciones, etc.) pueden partirse en varias líneas; las cortas
   (números, fechas, códigos) siguen en una sola línea. Funciona para todas las
   tablas del sistema sin tocar cada página. */
(function ajustarTablasLargas() {
  let pendiente = false;
  const marcar = () => {
    pendiente = false;
    document.querySelectorAll(".data-table tbody td").forEach((td) => {
      if (td.querySelector("input, select, textarea, button")) return;
      const largo = (td.textContent || "").trim().length > 14;
      if (td.classList.contains("wrap") !== largo) td.classList.toggle("wrap", largo);
    });
  };
  const programar = () => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(marcar);
  };
  new MutationObserver(programar).observe(document.body, { childList: true, subtree: true, characterData: true });
  programar();
})();

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<App />);
