# Publicar FinanzaPro 24/7 en la Nube

FinanzaPro usa **SQLite** (con bases de datos separadas por usuario en `DATA_DIR`), por lo que necesita un servidor con **disco persistente** (volumen).

## Paso 1: Subir el proyecto a GitHub

```powershell
cd C:\Users\venen\OneDrive\Desktop\FinanzaPro
git init
git add .
git commit -m "FinanzaPro v1 multi-usuario"
```

Luego crea un repositorio privado o público en https://github.com/new y sube el código:

```powershell
git branch -M main
git remote add origin https://github.com/TU_USUARIO/finanzapro.git
git push -u origin main
```

> Nota: la carpeta `data/` está ignorada en `.gitignore` y `.dockerignore` para no subir tus finanzas personales a GitHub.

---

## Opción A: Railway (Recomendada — muy rápida)

1. Crea una cuenta en https://railway.app e inicia sesión con GitHub.
2. Haz clic en **New Project -> Deploy from GitHub repo** y elige `finanzapro`.
3. Railway detectará automáticamente el `Dockerfile` y `railway.json`.
4. Agrega un **Volumen persistente**:
   - Entra a tu servicio -> pestaña **Volumes** -> **Add Volume**.
   - Mount Path: `/data`
5. En **Variables**, verifica que esté:
   - `DATA_DIR=/data`
6. En **Settings -> Networking**, haz clic en **Generate Domain** para obtener tu link `https://finanzapro-xxxx.up.railway.app`.

---

## Opción B: Render (Con Blueprint `render.yaml`)

1. Crea una cuenta en https://render.com e inicia sesión con GitHub.
2. Haz clic en **New -> Blueprint** y selecciona tu repo `finanzapro`.
3. Render leerá `render.yaml`, creará el servicio Docker con disco persistente en `/data` y te entregará tu URL HTTPS permanente.

---

## Cómo migrar tus datos locales a la nube

Una vez publicada la app:
1. En tu app local, ve a **Ajustes -> Descargar copia de seguridad (.db)**.
2. Crea tu cuenta en la app en la nube.
3. Ve a **Ajustes -> Restaurar respaldo (.db)** y sube el archivo descargado.
