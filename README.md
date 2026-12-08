# CaseritoAI - Landing Page

Landing page profesional para CaseritoAI, la aplicación móvil de gestión de bodegas en Perú.

## 🏗️ Estructura del Proyecto

```
web_landing_caserito/
├── frontend/              # Next.js app
│   ├── src/
│   │   ├── app/          # App router y páginas
│   │   └── components/   # Componentes React
│   ├── package.json
│   ├── next.config.js
│   ├── tsconfig.json
│   └── tailwind.config.js
├── backend/              # Reservado para API (Node.js/Express)
├── .github/workflows/    # GitHub Actions CI/CD
└── README.md
```

## 🚀 Inicio Rápido

### Requisitos
- Node.js 18+
- npm o yarn

### Instalación

```bash
# Instalar dependencias
cd frontend
npm install

# Desarrollo
npm run dev

# Build para producción
npm run build

# Servir build local
npm start
```

Abre [http://localhost:3000](http://localhost:3000) en tu navegador.

## 🔧 Configuración

### Variables de Entorno

Crea `.env.local` en la carpeta `frontend`:

```
NEXT_PUBLIC_GOOGLE_ANALYTICS_ID=G-XXXXXXXXXX
```

### Secrets en GitHub

Para que el deploy automático funcione, configura estos secrets:

1. `SSH_PRIVATE_KEY` - Tu clave SSH privada
2. `REMOTE_HOST` - IP o dominio del servidor (ej: hameraidata.com)
3. `REMOTE_USER` - Usuario SSH (ej: deploy)
4. `REMOTE_TARGET` - Ruta destino en el servidor (ej: /var/www/caseritoai)

## 📝 Componentes

### Pages
- `page.tsx` - Landing page principal

### Sections
- `Hero` - Sección principal con CTA
- `Problem` - Descripción del problema
- `Features` - 6 características principales
- `HowItWorks` - 4 pasos para usar la app
- `Pricing` - Planes de precios
- `FAQ` - Preguntas frecuentes

### Componentes Reutilizables
- `Navbar` - Navegación fija
- `Footer` - Pie de página

## 🎨 Diseño

- **Framework CSS**: Tailwind CSS
- **Icons**: Lucide React
- **Tipografía**: Inter (Google Fonts)
- **Colores**: Emerald (verde) como color primario

## 📱 Responsive

- Mobile-first approach
- Breakpoints: sm (640px), md (768px), lg (1024px)

## 🔐 SEO y Performance

- Metadata optimizada para SEO
- Open Graph tags
- Sitemap dinámico
- Compresión automática
- Image optimization

## 🚢 Deploy

### Automático (GitHub Actions)

1. Push a `main` dispara el build automáticamente
2. Si el build es exitoso, deploya vía SSH
3. Los archivos estáticos se copian al servidor

### Manual

```bash
# Compilar
npm run build

# Los archivos están en ./out
# Copiar contenido a tu servidor
scp -r out/* user@server:/var/www/caseritoai/
```

### Configurar Nginx

```nginx
server {
    listen 80;
    server_name caseritoai.hameraidata.com;

    root /var/www/caseritoai;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # Cache estático
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
```

## 📋 Checklist de Complétación

- [ ] Completar datos de la empresa (Razón Social, RUC, domicilio)
- [ ] Configurar Google Analytics (GA4)
- [ ] Configurar secrets en GitHub para deploy automático
- [ ] Actualizar email de contacto si es necesario
- [ ] Crear páginas legales (Términos, Privacidad, Reembolsos)
- [ ] Revisar y completar todos los `.missing-data`

## 📚 Tecnologías

- [Next.js 14](https://nextjs.org/)
- [React 18](https://react.dev/)
- [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS](https://tailwindcss.com/)
- [Lucide React](https://lucide.dev/)

## 🔐 Seguridad

- Headers de seguridad (X-Frame-Options, X-Content-Type-Options)
- CORS configurado
- Rate limiting en producción
- Variables de entorno protegidas

## 🚀 Próximas Features

- [ ] Páginas legales (Términos, Privacidad, Reembolsos)
- [ ] Sistema de contacto con notificaciones por email
- [ ] Blog/Noticias
- [ ] Integración con CRM
- [ ] Analytics avanzado

## 📧 Contacto

Email: hameaidata@gmail.com  
Sitio: https://caserito.hameraidata.com

## 📄 Licencia

Todos los derechos reservados © 2026 CaseritoAI
