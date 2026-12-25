# FinanzaPro — Control Financiero para Emprendimientos

Aplicación web moderna para controlar ingresos, gastos, presupuesto inicial, insumos, caja diaria y estadísticas detalladas (**por Día, Semana, Mes e Histórico**) con soporte **multi-usuario** (cada cuenta tiene su propia base de datos SQLite aislada).

## Funcionalidades principales

- **Presupuesto inicial y tope de gastos** al inicio del Dashboard con saldo disponible en caja y barra de progreso.
- **Dashboard interactivo** con selector **Día | Semana | Mes | Todo**, gráficos dinámicos y **Tabla de Cuadre Exacto**.
- **Movimientos (Ingresos y Gastos)** con filtros, **Pagado vs. Pendiente (Por cobrar / Por pagar)**, fecha de vencimiento y cálculo opcional de **IVA 19%**.
- **Caja y Fijos**: Cierre/Arqueo de caja diario (Efectivo vs. Banco/Transferencias) y carga en 1 clic de gastos e ingresos fijos mensuales.
- **Insumos + Historial automático**: control de stock, alertas de stock bajo, compras conectadas a gastos y línea de tiempo por insumo.
- **Catálogo de Productos/Servicios y Clientes**: vincula productos con recetas de insumos para calcular el **margen real** y descontar stock automáticamente al vender.
- **Reportes y Respaldos**: exportación a **Excel, PDF y CSV**, copia de seguridad y restauración `.db` en 1 clic, e instalable como **PWA**.
- **Multi-usuario y personalización**: cada usuario registrado tiene su espacio privado con logo, nombre del negocio y colores propios.

## Requisitos

- **Node.js 22.5+ / 24+** (usa el módulo nativo `node:sqlite`, sin compilación nativa).

## Cómo ejecutarlo localmente

```bash
npm install
npm run build
npm start
```

Luego abre `http://localhost:3000` en tu navegador y crea tu usuario.

## Despliegue 24/7 en la nube

Consulta [DEPLOY.md](./DEPLOY.md) para desplegarlo en **Railway** o **Render** usando el `Dockerfile` incluido con volumen persistente en `/data`.
