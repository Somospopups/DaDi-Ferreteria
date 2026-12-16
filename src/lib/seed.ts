import type { Db } from "./db";
import bcrypt from "bcryptjs";
import { slugify, shippingFor } from "./format";

type SeedProduct = {
  store: string;
  cat: string;
  name: string;
  brand: string;
  price: number;
  unit: string;
  stock: number;
  image: string | null;
  featured?: boolean;
  description: string;
};

function mulberry32(a: number) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CATEGORIES: {
  name: string;
  slug: string;
  icon: string;
  children: { name: string; slug: string }[];
}[] = [
  {
    name: "Construcción",
    slug: "construccion",
    icon: "Blocks",
    children: [
      { name: "Cementos, hormigones, cales y otros", slug: "cementos-hormigones" },
      { name: "Hierros y mallas de construcción", slug: "hierros-y-mallas" },
      { name: "Ladrillos cerámicos, hormigón, HCCA y comunes", slug: "ladrillos-ceramicos" },
      { name: "Construcción interior en seco y complementos", slug: "construccion-en-seco" },
      { name: "Chapas, policarbonato, tejas y zinguería para techos", slug: "chapas-y-techos" },
      { name: "Aislantes térmicos y acústicos", slug: "aislantes" },
      { name: "Maderas, fenólicos y OSB para construcción", slug: "maderas-fenolicos-osb" },
    ],
  },
  {
    name: "Tornillos, fijaciones y ferretería",
    slug: "tornillos-fijaciones",
    icon: "Wrench",
    children: [
      { name: "Tornillos, varillas, arandelas y tuercas", slug: "tornillos-tuercas" },
      { name: "Máquinas herramientas eléctricas y a batería", slug: "herramientas-electricas" },
      { name: "Herramientas manuales", slug: "herramientas-manuales" },
      { name: "Seguridad y EPP", slug: "seguridad-epp" },
    ],
  },
  {
    name: "Puertas y Ventanas",
    slug: "puertas-y-ventanas",
    icon: "DoorOpen",
    children: [
      { name: "Puertas de interior", slug: "puertas-de-interior" },
      { name: "Ventanas y aberturas de aluminio", slug: "ventanas-de-aluminio" },
      { name: "Herrajes y complementos de aberturas", slug: "herrajes-aberturas" },
    ],
  },
  {
    name: "Pisos y revestimientos",
    slug: "pisos-y-revestimientos",
    icon: "LayoutGrid",
    children: [
      { name: "Cerámicos y azulejos", slug: "ceramicos-y-azulejos" },
      { name: "Porcelanatos", slug: "porcelanatos" },
      { name: "Pegamentos, pastinas y complementos para pisos", slug: "pegamentos-pastinas" },
      { name: "Decks de madera elaborada y sintéticos", slug: "decks-y-maderas" },
    ],
  },
  {
    name: "Pinturas y decoración",
    slug: "pinturas-y-decoracion",
    icon: "PaintBucket",
    children: [
      { name: "Pinturas látex para interior y exterior", slug: "pinturas-latex" },
      { name: "Esmaltes", slug: "esmaltes" },
      { name: "Barnices, lacas e impregnantes para maderas", slug: "barnices-e-impregnantes" },
      { name: "Herramientas y complementos para pintar", slug: "accesorios-para-pintar" },
    ],
  },
  {
    name: "Instalaciones sanitarias y gas",
    slug: "instalaciones-sanitarias",
    icon: "ShowerHead",
    children: [
      { name: "Cañerías, conexiones, válvulas y accesorios para agua", slug: "canerias-y-conexiones" },
      { name: "Sanitarios, bañeras y accesorios", slug: "sanitarios-y-bachas" },
      { name: "Tanques de agua, cámaras y complementos", slug: "tanques-y-camaras" },
    ],
  },
  {
    name: "Membranas e impermeabilizantes",
    slug: "membranas-e-impermeabilizantes",
    icon: "Droplets",
    children: [
      { name: "Membranas asfálticas", slug: "membranas-asfalticas" },
      { name: "Membranas líquidas", slug: "membranas-liquidas" },
    ],
  },
  {
    name: "Electricidad e iluminación",
    slug: "electricidad-e-iluminacion",
    icon: "Zap",
    children: [
      { name: "Cables y conductores", slug: "cables-y-conductores" },
      { name: "Iluminación LED", slug: "iluminacion-led" },
      { name: "Tableros y protecciones", slug: "tableros-y-protecciones" },
    ],
  },
  {
    name: "Servicios de obra",
    slug: "servicios-de-obra",
    icon: "Truck",
    children: [{ name: "Alquiler de contenedores", slug: "alquiler-de-contenedores" }],
  },
];

const STORES: {
  slug: string;
  name: string;
  type: "fabricante" | "distribuidor";
  city: string;
  province: string;
  phone: string;
  rating: number;
  color: string;
  description: string;
  owner?: string;
}[] = [
  {
    slug: "comercial-cmp",
    name: "Comercial CMP",
    type: "distribuidor",
    city: "Garín",
    province: "Buenos Aires",
    phone: "5491140819660",
    rating: 4.6,
    color: "#1d4e71",
    description:
      "Distribuidor mayorista de materiales para la construcción con más de 30 años en el mercado. Entrega en obra en AMBA y envíos a todo el país.",
    owner: "vendedor@dadiferreteria.com.ar",
  },
  {
    slug: "centrosec",
    name: "Centrosec",
    type: "distribuidor",
    city: "San Miguel",
    province: "Buenos Aires",
    phone: "5491145678901",
    rating: 4.7,
    color: "#15814b",
    description:
      "Centro de distribución de cemento, áridos, membranas y cañerías. Retiro en sucursales de San Miguel y CABA con pedido previo.",
    owner: "centrosec@dadiferreteria.com.ar",
  },
  {
    slug: "aceros-del-norte",
    name: "Aceros del Norte",
    type: "fabricante",
    city: "Córdoba",
    province: "Córdoba",
    phone: "5493514567890",
    rating: 4.8,
    color: "#b45309",
    description:
      "Fabricante de hierros nervados, mallas sima y armaduras para hormigón armado. Planta y despacho en Córdoba capital.",
    owner: "aceros@dadiferreteria.com.ar",
  },
  {
    slug: "ceramicos-mediterraneo",
    name: "Cerámicos Mediterráneo",
    type: "distribuidor",
    city: "Córdoba",
    province: "Córdoba",
    phone: "5493515551234",
    rating: 4.5,
    color: "#0e7490",
    description:
      "Showroom de cerámicos, porcelanatos y ladrillos. Asesoramiento en obras y colocación de primera calidad.",
  },
  {
    slug: "pinturerias-quantum",
    name: "Pinturerías Quantum",
    type: "fabricante",
    city: "Rosario",
    province: "Santa Fe",
    phone: "5493414445566",
    rating: 4.4,
    color: "#9333ea",
    description:
      "Fábrica de pinturas látex, esmaltes, impregnantes y membranas líquidas. Control de calidad propio en cada partida.",
  },
  {
    slug: "yesos-y-placas-delta",
    name: "Yesos y Placas Delta",
    type: "fabricante",
    city: "CABA",
    province: "Buenos Aires",
    phone: "5491156781234",
    rating: 4.6,
    color: "#dc2626",
    description:
      "Fabricante de placas de yeso, perfiles galvanizados y masillas para construcción en seco. Despacho diario a obra.",
  },
  {
    slug: "sanitarios-rivadavia",
    name: "Sanitarios Rivadavia",
    type: "distribuidor",
    city: "CABA",
    province: "Buenos Aires",
    phone: "5491167892345",
    rating: 4.3,
    color: "#2563eb",
    description:
      "Distribuidor oficial de sanitarios, griferías y tanques de agua. Entrega a domicilio y retiro en depósito.",
  },
  {
    slug: "maderas-bosque-grande",
    name: "Maderas Bosque Grande",
    type: "fabricante",
    city: "Villa María",
    province: "Córdoba",
    phone: "5493533334455",
    rating: 4.7,
    color: "#7c2d12",
    description:
      "Aserradero y fábrica de aberturas: madera para construcción, fenólicos, OSB, decks y puertas de interior.",
  },
  {
    slug: "abba-contenedores",
    name: "Abba Contenedores",
    type: "fabricante",
    city: "Córdoba",
    province: "Córdoba",
    phone: "5493516667788",
    rating: 4.9,
    color: "#166534",
    description:
      "Alquiler de contenedores para escombros con entrega, retiro y disposición final de residuos incluidos. Pago online seguro.",
  },
  {
    slug: "ferreteria-industrial-rg",
    name: "Ferretería Industrial RG",
    type: "distribuidor",
    city: "Córdoba",
    province: "Córdoba",
    phone: "5493517778899",
    rating: 4.5,
    color: "#334155",
    description:
      "Ferretería industrial con fijaciones, herramientas, electricidad y EPP. Stock permanente para obra y mantenimiento.",
  },
];

const PRODUCTS: SeedProduct[] = [
  // Cementos, hormigones y cales
  { store: "centrosec", cat: "cementos-hormigones", name: "Cemento CPC 40 — bolsa de 50 kg", brand: "Cóndor", price: 12900, unit: "bolsa", stock: 480, image: "/img/products/cemento.jpg", featured: true, description: "Cemento Portland compuesto de alta resistencia para hormigones estructurales, carpetas y mampostería. Rendimiento aproximado: 8 bolsas por m³ de hormigón." },
  { store: "comercial-cmp", cat: "cementos-hormigones", name: "Cemento de albañilería — bolsa de 50 kg", brand: "Cóndor", price: 10400, unit: "bolsa", stock: 320, image: "/img/products/cemento.jpg", description: "Cemento para mezclas de asiento, revoques y tareas generales de albañilería." },
  { store: "centrosec", cat: "cementos-hormigones", name: "Cal hidráulica — bolsa de 25 kg", brand: "Andina", price: 6800, unit: "bolsa", stock: 150, image: "/img/products/cemento.jpg", description: "Cal hidráulica aérea para pastinas, pinturas a la cal y morteros de baja resistencia." },
  { store: "comercial-cmp", cat: "cementos-hormigones", name: "Hormigón elaborado H21 — por m³", brand: "CMP", price: 148000, unit: "m³", stock: 50, image: "/img/products/cemento.jpg", description: "Hormigón elaborado elaborado en planta, clase H21, con bombeo opcional. Coordinamos la entrega en obra según avance de llenado." },

  // Hierros y mallas
  { store: "aceros-del-norte", cat: "hierros-y-mallas", name: "Hierro nervado 8 mm × 12 m (A500)", brand: "Aceros del Norte", price: 9900, unit: "unidad", stock: 900, image: "/img/products/hierro.jpg", featured: true, description: "Barra de acero nervado A500 de 8 mm de diámetro y 12 metros de largo, para hormigón armado. Peso aproximado: 4,74 kg." },
  { store: "aceros-del-norte", cat: "hierros-y-mallas", name: "Hierro nervado 10 mm × 12 m (A500)", brand: "Aceros del Norte", price: 15200, unit: "unidad", stock: 640, image: "/img/products/hierro.jpg", description: "Barra de acero nervado A500 de 10 mm × 12 m para vigas, columnas y encadenados." },
  { store: "aceros-del-norte", cat: "hierros-y-mallas", name: "Hierro nervado 12 mm × 12 m (A500)", brand: "Aceros del Norte", price: 21800, unit: "unidad", stock: 410, image: "/img/products/hierro.jpg", description: "Barra de acero nervado A500 de 12 mm × 12 m para estructuras de mayor solicitación." },
  { store: "aceros-del-norte", cat: "hierros-y-mallas", name: "Malla sima 15×15 6 mm — 6,00 × 2,30 m", brand: "Aceros del Norte", price: 46500, unit: "unidad", stock: 120, image: "/img/products/hierro.jpg", featured: true, description: "Malla soldada de acero para losas y contrapisos. Cuadrícula de 15 × 15 cm con alambre de 6 mm." },
  { store: "aceros-del-norte", cat: "hierros-y-mallas", name: "Estribos 15×20 cm — atado × 100 unidades", brand: "Aceros del Norte", price: 12600, unit: "unidad", stock: 260, image: "/img/products/hierro.jpg", description: "Estribos cerrados de hierro nervado de 6 mm, listos para colocar en vigas y columnas." },

  // Ladrillos
  { store: "ceramicos-mediterraneo", cat: "ladrillos-ceramicos", name: "Ladrillo hueco 18×18×33 cm", brand: "Mediterráneo", price: 720, unit: "unidad", stock: 12000, image: "/img/products/ladrillos.jpg", featured: true, description: "Ladrillo cerámico hueco portante para muros exteriores e interiores. Excelente aislación térmica y acústica." },
  { store: "ceramicos-mediterraneo", cat: "ladrillos-ceramicos", name: "Ladrillo hueco 12×18×33 cm", brand: "Mediterráneo", price: 590, unit: "unidad", stock: 8000, image: "/img/products/ladrillos.jpg", description: "Ladrillo cerámico hueco para tabiques interiores y muros no portantes." },
  { store: "comercial-cmp", cat: "ladrillos-ceramicos", name: "Ladrillo común de campo", brand: "CMP", price: 420, unit: "unidad", stock: 5600, image: "/img/products/ladrillos.jpg", description: "Ladrillo cerámico común para mampostería revocada y usos generales de obra." },
  { store: "ceramicos-mediterraneo", cat: "ladrillos-ceramicos", name: "Bloque de hormigón 19×19×39 cm", brand: "Mediterráneo", price: 1350, unit: "unidad", stock: 2400, image: "/img/products/ladrillos.jpg", description: "Bloque de hormigón vibrado para muros portantes y no portantes, de colocación rápida." },

  // Construcción en seco
  { store: "yesos-y-placas-delta", cat: "construccion-en-seco", name: "Placa de yeso 1,20 × 2,40 m × 12,5 mm", brand: "Delta", price: 13900, unit: "unidad", stock: 420, image: "/img/products/placa_yeso.jpg", featured: true, description: "Placa de roca de yeso estándar de 12,5 mm para cielorrasos y tabiques. Bordes rebajados para toma de juntas." },
  { store: "yesos-y-placas-delta", cat: "construccion-en-seco", name: "Placa de yeso resistente a la humedad (RH) 1,20 × 2,40 m", brand: "Delta", price: 17200, unit: "unidad", stock: 180, image: "/img/products/placa_yeso.jpg", description: "Placa con núcleo hidrófugo y cartón verde, apta para baños, cocinas y lavaderos." },
  { store: "yesos-y-placas-delta", cat: "construccion-en-seco", name: "Masilla lista para juntas — balde 20 kg", brand: "Delta", price: 17500, unit: "unidad", stock: 140, image: "/img/products/pintura.jpg", description: "Masilla de terminación lista para usar en tomas de juntas, refuerzos y terminación interior." },
  { store: "yesos-y-placas-delta", cat: "construccion-en-seco", name: "Montante galvanizado 70 mm × 2,60 m", brand: "Delta", price: 5400, unit: "unidad", stock: 1500, image: "/img/products/perfil.jpg", description: "Perfil montante de acero galvanizado de 70 mm para tabiques de construcción en seco." },
  { store: "yesos-y-placas-delta", cat: "construccion-en-seco", name: "Solera galvanizada 70 mm × 2,60 m", brand: "Delta", price: 5200, unit: "unidad", stock: 1300, image: "/img/products/perfil.jpg", description: "Solera de acero galvanizado de 70 mm para anclaje de tabiques a piso y cielorraso." },
  { store: "yesos-y-placas-delta", cat: "construccion-en-seco", name: "Perfil omega galvanizado × 3,00 m", brand: "Delta", price: 4100, unit: "unidad", stock: 900, image: "/img/products/perfil.jpg", description: "Perfil omega para cielorrasos suspendidos y estructuras de placas." },
  { store: "yesos-y-placas-delta", cat: "construccion-en-seco", name: "Cinta de papel microperforada 150 m", brand: "Delta", price: 4200, unit: "rollo", stock: 300, image: "/img/products/perfil.jpg", description: "Cinta de papel para el tratamiento de juntas entre placas de yeso." },

  // Chapas y techos
  { store: "comercial-cmp", cat: "chapas-y-techos", name: "Chapa sinusoidal galvanizada N°25 — 3,66 m", brand: "GalvaSur", price: 27900, unit: "unidad", stock: 220, image: "/img/products/chapa.jpg", featured: true, description: "Chapa sinusoidal de acero galvanizado para cubiertas. Ondulación 25, consultá por colores prepintados." },
  { store: "comercial-cmp", cat: "chapas-y-techos", name: "Chapa trapezoidal prepintada — 3,00 m", brand: "GalvaSur", price: 33500, unit: "unidad", stock: 150, image: "/img/products/chapa.jpg", description: "Chapa trapezoidal prepintada en poliéster, disponible en colores a elección según stock." },
  { store: "comercial-cmp", cat: "chapas-y-techos", name: "Policarbonato alveolar 2,10 × 5,80 m", brand: "GalvaSur", price: 95000, unit: "unidad", stock: 40, image: "/img/products/chapa.jpg", description: "Plancha de policarbonato alveolar traslúcido de 8 mm, ideal para techos y cerramientos livianos." },
  { store: "comercial-cmp", cat: "chapas-y-techos", name: "Cumbrera de chapa galvanizada 0,30 × 2 m", brand: "GalvaSur", price: 12400, unit: "unidad", stock: 180, image: "/img/products/chapa.jpg", description: "Cumbrera galvanizada para el encuentro de faldones de cubierta." },

  // Aislantes
  { store: "ferreteria-industrial-rg", cat: "aislantes", name: "Lana de vidrio R3 — rollo 50 mm", brand: "IsoPro", price: 38600, unit: "rollo", stock: 90, image: "/img/products/aislante.jpg", description: "Rollo de lana de vidrio de 50 mm con barrera de vapor opcional. Aislación térmica y acústica para techos y paredes." },
  { store: "ferreteria-industrial-rg", cat: "aislantes", name: "Poliestireno expandido 5 cm — placa 1 × 1 m", brand: "IsoPro", price: 9200, unit: "unidad", stock: 260, image: "/img/products/aislante.jpg", description: "Plancha de EPS de 5 cm de espesor para aislación bajo contrapiso y cielorrasos." },

  // Maderas, fenólicos y OSB
  { store: "maderas-bosque-grande", cat: "maderas-fenolicos-osb", name: "Tablero OSB 18 mm — 1,22 × 2,44 m", brand: "Bosque Grande", price: 38900, unit: "unidad", stock: 130, image: "/img/products/madera.jpg", description: "Tablero de virutas orientadas (OSB) de 18 mm para cerramientos, techos y placas estructurales." },
  { store: "maderas-bosque-grande", cat: "maderas-fenolicos-osb", name: "Fenólico 18 mm — 1,22 × 2,44 m", brand: "Bosque Grande", price: 62500, unit: "unidad", stock: 85, image: "/img/products/madera.jpg", description: "Tablero compensado fenólico de 18 mm para encofrados y usos a la intemperie." },
  { store: "maderas-bosque-grande", cat: "maderas-fenolicos-osb", name: "Tirante de pino cepillado 2×4\" × 3,20 m", brand: "Bosque Grande", price: 7400, unit: "unidad", stock: 700, image: "/img/products/madera.jpg", description: "Tirante de pino cepillado y secado en cámara, sección real 36 × 87 mm, uso estructural y cielorrasos." },

  // Tornillos y fijaciones
  { store: "ferreteria-industrial-rg", cat: "tornillos-tuercas", name: "Tornillo autoperforante 8×1\" — caja × 500", brand: "Fijamax", price: 9800, unit: "caja", stock: 380, image: "/img/products/tornillos.jpg", description: "Tornillos autoperforantes con arandela de goma para fijación de chapas y perfiles metálicos." },
  { store: "ferreteria-industrial-rg", cat: "tornillos-tuercas", name: "Tarugo plástico 8 mm — caja × 100", brand: "Fijamax", price: 3900, unit: "caja", stock: 500, image: "/img/products/tornillos.jpg", description: "Tarugos de expansión de nylon de 8 mm para fijaciones en mampostería." },
  { store: "ferreteria-industrial-rg", cat: "tornillos-tuercas", name: "Tornillo para placa de yeso 6×1\" — caja × 1000", brand: "Fijamax", price: 14900, unit: "caja", stock: 210, image: "/img/products/tornillos.jpg", description: "Tornillos negros con punta aguja para fijación de placas de yeso a perfiles galvanizados." },

  // Herramientas eléctricas
  { store: "ferreteria-industrial-rg", cat: "herramientas-electricas", name: "Taladro percutor 650 W", brand: "Brux", price: 96000, unit: "unidad", stock: 38, image: "/img/products/herramienta.jpg", featured: true, description: "Taladro percutor de 650 W con mandril de 13 mm, velocidad variable y función percusión para mampostería." },
  { store: "ferreteria-industrial-rg", cat: "herramientas-electricas", name: "Amoladora angular 4½\" 850 W", brand: "Brux", price: 118000, unit: "unidad", stock: 25, image: "/img/products/herramienta.jpg", description: "Amoladora angular de 850 W para corte y desbaste de metal y mampostería. Incluye disco." },

  // Herramientas manuales
  { store: "ferreteria-industrial-rg", cat: "herramientas-manuales", name: "Nivel de burbuja 60 cm aluminio", brand: "Brux", price: 12400, unit: "unidad", stock: 90, image: "/img/products/herramienta.jpg", description: "Nivel de aluminio con tres burbujas (horizontal, vertical y 45°) y base fresada." },
  { store: "ferreteria-industrial-rg", cat: "herramientas-manuales", name: "Cuchara de albañil 20 cm", brand: "Brux", price: 8900, unit: "unidad", stock: 130, image: "/img/products/herramienta.jpg", description: "Cuchara de acero forjado con mango de madera laqueada, hoja de 20 cm." },

  // Seguridad y EPP
  { store: "ferreteria-industrial-rg", cat: "seguridad-epp", name: "Casco de seguridad liviano con arnés", brand: "SafePro", price: 11900, unit: "unidad", stock: 150, image: null, description: "Casco de polietileno de alta densidad con suspensión de 6 puntos y barbijo ajustable." },
  { store: "ferreteria-industrial-rg", cat: "seguridad-epp", name: "Guantes de trabajo poliéster — par", brand: "SafePro", price: 3400, unit: "unidad", stock: 400, image: null, description: "Guantes con palma de PVC rugoso para tareas generales de obra." },

  // Puertas de interior
  { store: "maderas-bosque-grande", cat: "puertas-de-interior", name: "Puerta placa interior 80 cm blanca con marco", brand: "Bosque Grande", price: 64900, unit: "unidad", stock: 60, image: "/img/products/puerta.jpg", featured: true, description: "Puerta placa hueca de 80 cm pintada de blanco satinado, con marco y tapajuntas. Bisagras incluidas." },
  { store: "maderas-bosque-grande", cat: "puertas-de-interior", name: "Puerta placa interior 70 cm roble", brand: "Bosque Grande", price: 61500, unit: "unidad", stock: 45, image: "/img/products/puerta.jpg", description: "Puerta placa de 70 cm con lámina de roble, marco y tapajuntas del mismo tono." },

  // Ventanas de aluminio
  { store: "comercial-cmp", cat: "ventanas-de-aluminio", name: "Ventana corrediza de aluminio 120 × 110 cm", brand: "AluLine", price: 128000, unit: "unidad", stock: 30, image: "/img/products/ventana.jpg", description: "Ventana corrediza de aluminio línea A30 con vidrio 4 mm, premarcada, lista para colocar." },

  // Herrajes
  { store: "ferreteria-industrial-rg", cat: "herrajes-aberturas", name: "Bisagra para puerta placa — juego × 3", brand: "Fijamax", price: 6800, unit: "unidad", stock: 190, image: null, description: "Juego de 3 bisagras metálicas pavonadas de 3½\" para puertas placa." },

  // Cerámicos y azulejos
  { store: "ceramicos-mediterraneo", cat: "ceramicos-y-azulejos", name: "Cerámica 45×45 cm — 2da calidad (m²)", brand: "Mediterráneo", price: 12800, unit: "m²", stock: 850, image: "/img/products/ceramica.jpg", description: "Cerámica esmaltada de 45×45 cm, segunda calidad (tolerancias de tono), ideal para obra y alquileres." },
  { store: "ceramicos-mediterraneo", cat: "ceramicos-y-azulejos", name: "Azulejo 25×35 cm blanco brillante (m²)", brand: "Mediterráneo", price: 11900, unit: "m²", stock: 420, image: "/img/products/ceramica.jpg", description: "Azulejo cerámico blanco brillante para revestimiento de baños y cocinas." },

  // Porcelanatos
  { store: "ceramicos-mediterraneo", cat: "porcelanatos", name: "Porcelanato 60×60 cm símil mármol — 1ra (m²)", brand: "Mediterráneo", price: 21900, unit: "m²", stock: 640, image: "/img/products/ceramica.jpg", featured: true, description: "Porcelanato de primera calidad, 60×60 cm, terminación pulida símil mármol. Junta mínima recomendada 2 mm." },
  { store: "ceramicos-mediterraneo", cat: "porcelanatos", name: "Porcelanato 80×80 cm cementicio — 1ra (m²)", brand: "Mediterráneo", price: 26500, unit: "m²", stock: 380, image: "/img/products/ceramica.jpg", description: "Porcelanato 80×80 cm de aspecto cementicio, apto para interior y exterior." },

  // Pegamentos y pastinas
  { store: "centrosec", cat: "pegamentos-pastinas", name: "Pegamento adhesivo para cerámicos — bolsa 25 kg", brand: "Pegamax", price: 8900, unit: "bolsa", stock: 260, image: "/img/products/cemento.jpg", description: "Adhesivo cementício para colocación de cerámicos y porcelanatos en piso y pared. Rinde 5 m² aprox." },
  { store: "centrosec", cat: "pegamentos-pastinas", name: "Pastina para juntas 5 kg", brand: "Pegamax", price: 5600, unit: "bolsa", stock: 190, image: "/img/products/cemento.jpg", description: "Pastina cementícia para el sellado de juntas entre cerámicos. Consultá colores disponibles." },

  // Decks
  { store: "maderas-bosque-grande", cat: "decks-y-maderas", name: "Deck de madera elaborada 19 mm — 12 × 240 cm", brand: "Bosque Grande", price: 18900, unit: "unidad", stock: 320, image: "/img/products/madera.jpg", description: "Tabla de deck de madera elaborada con tratamiento autoclave, ranurada, de 19 × 12 × 240 cm." },

  // Pinturas látex
  { store: "pinturerias-quantum", cat: "pinturas-latex", name: "Látex interior mate 20 L", brand: "Quantum", price: 34900, unit: "unidad", stock: 210, image: "/img/products/pintura.jpg", featured: true, description: "Pintura látex acrílica interior de alto cubrimiento, lavable y de secado rápido. Rinde 140 m² por balde." },
  { store: "pinturerias-quantum", cat: "pinturas-latex", name: "Látex exterior acrílico 20 L", brand: "Quantum", price: 46800, unit: "unidad", stock: 140, image: "/img/products/pintura.jpg", description: "Látex acrílico para exterior con filtro UV y resistencia al clima. Ideal frentes y medianeras." },

  // Esmaltes
  { store: "pinturerias-quantum", cat: "esmaltes", name: "Esmalte sintético brillante 4 L", brand: "Quantum", price: 28400, unit: "unidad", stock: 95, image: "/img/products/pintura.jpg", description: "Esmalte sintético de alto brillo para madera y metal, secado rápido y excelente nivelación." },

  // Barnices e impregnantes
  { store: "pinturerias-quantum", cat: "barnices-e-impregnantes", name: "Impregnante protector para maderas 4 L", brand: "Quantum", price: 29900, unit: "unidad", stock: 120, image: "/img/products/pintura.jpg", description: "Impregnante con filtro UV para protección de maderas exteriores. Tonos cedro, roble y natural." },

  // Accesorios para pintar
  { store: "pinturerias-quantum", cat: "accesorios-para-pintar", name: "Rodillo antigota 22 cm + repuesto", brand: "Quantum", price: 8900, unit: "unidad", stock: 160, image: "/img/products/pintura.jpg", description: "Rodillo de lana sintética de 22 cm con jaula y mango ergonómico. Incluye un repuesto." },

  // Membranas asfálticas
  { store: "centrosec", cat: "membranas-asfalticas", name: "Membrana asfáltica 4 mm con geotextil — rollo 10 m²", brand: "HidroMax", price: 42900, unit: "rollo", stock: 110, image: "/img/products/membrana.jpg", description: "Membrana asfáltica de 4 mm con armadura de geotextil para impermeabilización de cubiertas y terrazas." },
  { store: "centrosec", cat: "membranas-asfalticas", name: "Membrana autoadhesiva 3 mm — rollo 10 m²", brand: "HidroMax", price: 38500, unit: "rollo", stock: 95, image: "/img/products/membrana.jpg", description: "Membrana autoadhesiva de aplicación en frío, ideal para reparaciones y superficies verticales." },

  // Membranas líquidas
  { store: "pinturerias-quantum", cat: "membranas-liquidas", name: "Membrana líquida poliuretánica 20 kg", brand: "Quantum", price: 58900, unit: "unidad", stock: 70, image: "/img/products/pintura.jpg", description: "Membrana líquida de poliuretano para cubiertas y azoteas. Elástica, sin juntas y de larga duración." },

  // Cañerías y conexiones
  { store: "centrosec", cat: "canerias-y-conexiones", name: "Caño PVC desagüe 110 mm × 4 m", brand: "PlastSur", price: 16900, unit: "unidad", stock: 240, image: "/img/products/caneria.jpg", featured: true, description: "Caño de PVC para desagüe cloacal y pluvial, diámetro 110 mm, largo 4 m, norma IRAM." },
  { store: "centrosec", cat: "canerias-y-conexiones", name: "Caño termofusión 20 mm × 4 m", brand: "PlastSur", price: 9400, unit: "unidad", stock: 310, image: "/img/products/caneria.jpg", description: "Caño de polipropileno copolímero random para agua fría y caliente, 20 mm × 4 m." },
  { store: "centrosec", cat: "canerias-y-conexiones", name: "Codo PVC 90° 110 mm", brand: "PlastSur", price: 2650, unit: "unidad", stock: 900, image: "/img/products/caneria.jpg", description: "Codo a 90° de PVC de 110 mm con enchufe y junta para desagües." },
  { store: "centrosec", cat: "canerias-y-conexiones", name: "Tee PVC 110 mm", brand: "PlastSur", price: 3400, unit: "unidad", stock: 700, image: "/img/products/caneria.jpg", description: "Tee de PVC de 110 mm para derivaciones de desagüe." },
  { store: "centrosec", cat: "canerias-y-conexiones", name: "Válvula esférica 1/2\"", brand: "PlastSur", price: 8200, unit: "unidad", stock: 260, image: "/img/products/caneria.jpg", description: "Válvula esférica de latón cromado de 1/2\" con palanca, para agua fría y caliente." },

  // Sanitarios y bachas
  { store: "sanitarios-rivadavia", cat: "sanitarios-y-bachas", name: "Inodoro largo con mochila y descarga dual", brand: "Rivadavia", price: 186000, unit: "unidad", stock: 40, image: "/img/products/sanitario.jpg", featured: true, description: "Inodoro de loza sanitaria con mochila y mecanismo de descarga dual 3/6 L. Incluye asiento y herrajes." },
  { store: "sanitarios-rivadavia", cat: "sanitarios-y-bachas", name: "Bacha de apoyo cerámica 55 cm", brand: "Rivadavia", price: 72000, unit: "unidad", stock: 55, image: "/img/products/sanitario.jpg", description: "Bacha de apoyo de loza blanca de 55 cm con rebalse, para baños de apoyo o con mueble." },
  { store: "sanitarios-rivadavia", cat: "sanitarios-y-bachas", name: "Grifería monocomando para lavatorio", brand: "Rivadavia", price: 48500, unit: "unidad", stock: 80, image: "/img/products/sanitario.jpg", description: "Monocomando de fundición cromado con aireador, para lavatorio. Cierre cerámico de larga vida." },

  // Tanques
  { store: "sanitarios-rivadavia", cat: "tanques-y-camaras", name: "Tanque de agua tricapa 1100 L", brand: "AguaMax", price: 192000, unit: "unidad", stock: 18, image: "/img/products/tanque.jpg", description: "Tanque tricapa con capa interna negra anti-algas, refuerzos estructurales y tapa hermética." },

  // Cables
  { store: "ferreteria-industrial-rg", cat: "cables-y-conductores", name: "Cable unipolar 2,5 mm² — rollo 100 m", brand: "Electra", price: 52000, unit: "rollo", stock: 120, image: "/img/products/electricidad.jpg", description: "Cable unipolar de cobre recocido, aislación PVC, sección 2,5 mm², para instalaciones eléctricas fijas." },
  { store: "ferreteria-industrial-rg", cat: "cables-y-conductores", name: "Cable taller 2×1,5 mm² — rollo 100 m", brand: "Electra", price: 46800, unit: "rollo", stock: 95, image: "/img/products/electricidad.jpg", description: "Cable bipolar tipo taller de 2 × 1,5 mm² para instalaciones de iluminación y tomas." },

  // Iluminación LED
  { store: "ferreteria-industrial-rg", cat: "iluminacion-led", name: "Panel LED redondo 18 W luz fría", brand: "Electra", price: 5900, unit: "unidad", stock: 340, image: "/img/products/electricidad.jpg", description: "Panel LED de embutir de 18 W, luz fría 6500 K, driver incluido. Diámetro 22 cm." },
  { store: "ferreteria-industrial-rg", cat: "iluminacion-led", name: "Reflector LED 50 W — exterior", brand: "Electra", price: 18700, unit: "unidad", stock: 130, image: "/img/products/electricidad.jpg", description: "Reflector LED de 50 W con IP65 para exterior, luz fría, ideal para patios, frentes y galpones." },

  // Tableros y protecciones
  { store: "ferreteria-industrial-rg", cat: "tableros-y-protecciones", name: "Disyuntor bipolar 2×25 A", brand: "Electra", price: 14800, unit: "unidad", stock: 150, image: "/img/products/electricidad.jpg", description: "Interruptor automático diferencial bipolar de 25 A, sensibilidad 30 mA, norma IEC." },
  { store: "ferreteria-industrial-rg", cat: "tableros-y-protecciones", name: "Tablero eléctrico 12 módulos estanco", brand: "Electra", price: 22400, unit: "unidad", stock: 80, image: "/img/products/electricidad.jpg", description: "Gabinete estanco IP65 para 12 módulos, con puerta y riel DIN." },

  // Servicios de obra
  { store: "abba-contenedores", cat: "alquiler-de-contenedores", name: "Alquiler contenedor 5 m³ — Zona 0 a 10 km (7 días)", brand: "Abba", price: 117000, unit: "servicio", stock: 999, image: "/img/products/contenedor.jpg", featured: true, description: "Alquiler de contenedor de 5 m³ por 7 días con entrega y retiro incluidos, disposición final de residuos y pago online seguro. Zona Verde 0–10 km. Reservá con 48 hs de anticipación." },
  { store: "abba-contenedores", cat: "alquiler-de-contenedores", name: "Alquiler contenedor 10 m³ — Zona 0 a 10 km (7 días)", brand: "Abba", price: 164000, unit: "servicio", stock: 999, image: "/img/products/contenedor.jpg", description: "Alquiler de contenedor de 10 m³ por 7 días con entrega, retiro y disposición final de residuos incluidos. Zona Verde 0–10 km." },
];

export async function seed(db: Db) {
  // Se ejecuta UNA vez, sobre la base vacía. Armamos todas las sentencias con ids
  // explícitos (1, 2, 3...) y las aplicamos en lote: 1–2 viajes en vez de ~250.
  const nowIso = () => new Date().toISOString().slice(0, 19).replace("T", " ");
  const hash = (pw: string) => bcrypt.hashSync(pw, 10);
  const stmts: { sql: string; args: unknown[] }[] = [];
  const add = (sql: string, ...args: unknown[]) => stmts.push({ sql, args });

  // ---- Users ----
  const uAdmin = 1, uVendor = 2, uCentrosec = 3, uAceros = 4, uBuyer = 5, uBuyer2 = 6, uBuyer3 = 7;
  const users: [number, string, string, string, string, string | null, string][] = [
    [uAdmin, "Administrador DA-DI", "admin@dadiferreteria.com.ar", "admin123", "admin", "5491100000001", "2025-11-01 10:00:00"],
    [uVendor, "Gonzalo Pérez", "vendedor@dadiferreteria.com.ar", "vendedor123", "vendor", "5491140819660", "2025-12-10 09:30:00"],
    [uCentrosec, "Marina Suárez", "centrosec@dadiferreteria.com.ar", "vendedor123", "vendor", "5491145678901", "2026-01-15 11:00:00"],
    [uAceros, "Hernán Quiroga", "aceros@dadiferreteria.com.ar", "vendedor123", "vendor", "5493514567890", "2026-02-03 12:15:00"],
    [uBuyer, "Lucía Fernández", "comprador@dadiferreteria.com.ar", "comprador123", "buyer", "5493514001122", "2026-03-05 15:20:00"],
    [uBuyer2, "Estudio Arq. Ríos", "estudio@dadiferreteria.com.ar", "comprador123", "buyer", "5493514003344", "2026-04-12 10:05:00"],
    [uBuyer3, "Constructora Llanos SRL", "constructora@dadiferreteria.com.ar", "comprador123", "buyer", "5493514005566", "2026-05-20 16:45:00"],
  ];
  for (const [id, name, email, pw, role, phone, created] of users) {
    add("INSERT INTO users (id, name, email, password_hash, role, phone, created_at) VALUES (?,?,?,?,?,?,?)", id, name, email, hash(pw), role, phone, created);
  }
  // v28: el admin demo es el DUEÑO (acceso total); los vendor son "vendedor" y el resto de los admin, "administrativo"
  add("UPDATE users SET is_owner = 1, staff_kind = 'administrativo' WHERE id = ?", uAdmin);
  add("UPDATE users SET staff_kind = 'vendedor' WHERE role = 'vendor'");
  add("UPDATE users SET staff_kind = 'administrativo' WHERE role = 'admin' AND id <> ?", uAdmin);

  // Datos de ficha para la sección Clientes (direcciones y CUIT de ejemplo)
  add("UPDATE users SET address = ?, city = ?, province = ?, zip = ?, cuit = ? WHERE id = ?", "Av. Rafael Núñez 4250", "Córdoba", "Córdoba", "5147", null, uBuyer);
  add("UPDATE users SET address = ?, city = ?, province = ?, zip = ?, cuit = ? WHERE id = ?", "Belgrano 1120, Piso 3", "Córdoba", "Córdoba", "5000", "20-28456789-8", uBuyer2);
  add("UPDATE users SET address = ?, city = ?, province = ?, zip = ?, cuit = ? WHERE id = ?", "Ruta 20 Km 12, Lote 44", "Villa Allende", "Córdoba", "5105", "30-71234567-1", uBuyer3);
  // Condición frente al IVA: 5 = Consumidor Final, 1 = Responsable Inscripto
  add("UPDATE users SET iva_cond = ? WHERE id = ?", 5, uBuyer);
  add("UPDATE users SET iva_cond = ? WHERE id = ?", 1, uBuyer2);
  add("UPDATE users SET iva_cond = ? WHERE id = ?", 1, uBuyer3);

  // ---- Stores ----
  const storeIdBySlug: Record<string, number> = {};
  const ownerByEmail: Record<string, number> = {
    "vendedor@dadiferreteria.com.ar": uVendor,
    "centrosec@dadiferreteria.com.ar": uCentrosec,
    "aceros@dadiferreteria.com.ar": uAceros,
  };
  for (let i = 0; i < STORES.length; i++) {
    const s = STORES[i];
    const created = `2026-0${(i % 6) + 1}-1${i % 9} 10:00:00`;
    const id = i + 1;
    storeIdBySlug[s.slug] = id;
    add(
      "INSERT INTO stores (id, owner_user_id, name, slug, type, description, city, province, phone, rating, color, active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?)",
      id, s.owner ? ownerByEmail[s.owner] : null,
      s.name, s.slug, s.type, s.description, s.city, s.province, s.phone, s.rating, s.color, created
    );
  }

  // ---- Categories ----
  const catIdBySlug: Record<string, number> = {};
  let catSeq = 0;
  for (const c of CATEGORIES) {
    const topId = ++catSeq;
    catIdBySlug[c.slug] = topId;
    add("INSERT INTO categories (id, name, slug, parent_id, icon) VALUES (?,?,?,?,?)", topId, c.name, c.slug, null, c.icon);
    for (const sub of c.children) {
      const subId = ++catSeq;
      catIdBySlug[sub.slug] = subId;
      add("INSERT INTO categories (id, name, slug, parent_id, icon) VALUES (?,?,?,?,?)", subId, sub.name, sub.slug, topId, null);
    }
  }

  // ---- Products ----
  const productRows: { id: number; store_id: number; price: number; name: string; unit: string; image: string | null }[] = [];
  for (let i = 0; i < PRODUCTS.length; i++) {
    const p = PRODUCTS[i];
    const slug = slugify(p.name);
    const daysAgo = 5 + ((i * 7) % 170);
    const created = new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0, 19).replace("T", " ");
    const id = i + 1;
    add(
      "INSERT INTO products (id, store_id, category_id, name, slug, brand, description, price, unit, stock, image, featured, active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1,?)",
      id, storeIdBySlug[p.store], catIdBySlug[p.cat], p.name, slug, p.brand, p.description, p.price, p.unit, p.stock, p.image, p.featured ? 1 : 0, created
    );
    productRows.push({ id, store_id: storeIdBySlug[p.store], price: p.price, name: p.name, unit: p.unit, image: p.image });
  }

  // ---- Orders ----
  const rng = mulberry32(20261215);
  const buyers = [uBuyer, uBuyer2, uBuyer3, uBuyer];
  const buyerInfo: Record<number, { name: string; addr: string; city: string; prov: string; zip: string; phone: string }> = {
    [uBuyer as number]: { name: "Lucía Fernández", addr: "Av. Rafael Núñez 4250", city: "Córdoba", prov: "Córdoba", zip: "5147", phone: "5493514001122" },
    [uBuyer2 as number]: { name: "Estudio Arq. Ríos", addr: "Belgrano 1120, Piso 3", city: "Córdoba", prov: "Córdoba", zip: "5000", phone: "5493514003344" },
    [uBuyer3 as number]: { name: "Constructora Llanos SRL", addr: "Ruta 20 Km 12, Lote 44", city: "Villa Allende", prov: "Córdoba", zip: "5105", phone: "5493514005566" },
  };
  const statuses = [
    "entregado", "entregado", "entregado", "entregado", "entregado", "entregado", "entregado", "entregado",
    "enviado", "enviado", "en_preparacion", "en_preparacion", "confirmado", "confirmado", "pendiente", "cancelado",
  ];
  const payments = ["Mercado Pago", "Transferencia bancaria", "Tarjeta de crédito", "Efectivo"];
  const notesPool = [null, null, "Entregar en obra antes de las 12 hs.", null, "Llamar antes de llegar.", null, "Dejar en portería.", null];

  let itemSeq = 0;
  for (let i = 0; i < statuses.length; i++) {
    const status = statuses[i];
    const daysAgo = Math.floor((i / statuses.length) * 175) + 1; // spread over ~6 months, newest first
    const created = new Date(Date.now() - daysAgo * 86400000 - Math.floor(rng() * 8) * 3600000).toISOString().slice(0, 19).replace("T", " ");
    const buyer = buyers[i % buyers.length] as number;
    const info = buyerInfo[buyer];
    const delivery = rng() < 0.7 ? "envio" : "retiro";
    const payment = payments[Math.floor(rng() * payments.length)];

    const nItems = 1 + Math.floor(rng() * 4);
    const chosen = new Set<number>();
    const items: { p: (typeof productRows)[number]; qty: number }[] = [];
    while (chosen.size < nItems) {
      const idx = Math.floor(rng() * productRows.length);
      if (chosen.has(idx)) continue;
      chosen.add(idx);
      const p = productRows[idx];
      let qty = 1 + Math.floor(rng() * (p.price < 20000 ? 12 : 4));
      if (p.unit === "servicio") qty = 1;
      items.push({ p, qty });
    }
    const subtotal = items.reduce((acc, { p, qty }) => acc + p.price * qty, 0);
    const shipping = shippingFor(subtotal, delivery);
    const total = subtotal + shipping;

    // Cobrado: los pedidos ya entregados/enviados/en preparación y los del estudio se dan por cobrados.
    // Quedan impagos (para probar el filtro "Con deuda"): un confirmado de Lucía y un pendiente de la Constructora.
    const paid =
      ["entregado", "enviado", "en_preparacion"].includes(status as string) ||
      ((status as string) === "confirmado" && buyer === uBuyer2)
        ? 1
        : 0;

    const orderId = i + 1;
    add(
      "INSERT INTO orders (id, user_id, status, subtotal, shipping, total, payment_method, delivery_method, address, city, province, zip, phone, notes, paid, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      orderId, buyer, status, subtotal, shipping, total, payment, delivery,
      delivery === "envio" ? info.addr : null,
      info.city, info.prov, info.zip, info.phone, notesPool[i % notesPool.length], paid, created
    );
    for (const { p, qty } of items) {
      add(
        "INSERT INTO order_items (id, order_id, product_id, store_id, product_name, unit, image, unit_price, quantity, line_total) VALUES (?,?,?,?,?,?,?,?,?,?)",
        ++itemSeq, orderId, p.id, p.store_id, p.name, p.unit, p.image, p.price, qty, p.price * qty
      );
    }
  }

  // ---- Quote (presupuesto) for the demo buyer ----
  add("INSERT INTO quotes (id, user_id, name, status, created_at) VALUES (?,?,?,?,?)", 1, uBuyer, "Presupuesto — Casa quinta, Etapa 1", "borrador", nowIso());
  const pick = (name: string) => productRows.find((p) => p.name === name)?.id;
  const q1 = pick("Cemento CPC 40 — bolsa de 50 kg");
  const q2 = pick("Ladrillo hueco 18×18×33 cm");
  const q3 = pick("Hierro nervado 8 mm × 12 m (A500)");
  let qiSeq = 0;
  if (q1) add("INSERT INTO quote_items (id, quote_id, product_id, quantity) VALUES (?,?,?,?)", ++qiSeq, 1, q1, 40);
  if (q2) add("INSERT INTO quote_items (id, quote_id, product_id, quantity) VALUES (?,?,?,?)", ++qiSeq, 1, q2, 1500);
  if (q3) add("INSERT INTO quote_items (id, quote_id, product_id, quantity) VALUES (?,?,?,?)", ++qiSeq, 1, q3, 60);

  // ---- CRM de clientes: anotaciones, remitos y notas de crédito de ejemplo ----
  add("INSERT INTO customer_notes (id, user_id, body, created_at) VALUES (?,?,?,?)", 1, uBuyer, "Cliente de confianza. Prefiere que le avisemos por WhatsApp antes de despachar.", "2026-06-02 11:00:00");
  add("INSERT INTO customer_notes (id, user_id, body, created_at) VALUES (?,?,?,?)", 2, uBuyer, "Pagó siempre en término. Consultó por precio de tejas para el techo (pendiente).", "2026-07-18 16:20:00");
  add("INSERT INTO customer_notes (id, user_id, body, created_at) VALUES (?,?,?,?)", 3, uBuyer2, "Estudio de arquitectura: pide siempre factura A y presupuesto formal.", "2026-05-30 10:10:00");
  add("INSERT INTO customer_notes (id, user_id, body, created_at) VALUES (?,?,?,?)", 4, uBuyer3, "Obra en Villa Allende: entregar en portón lateral, avisar 1 día antes.", "2026-06-14 09:40:00");

  add("INSERT INTO delivery_notes (id, user_id, order_id, number, description, status, amount, created_at) VALUES (?,?,?,?,?,?,?,?)", 1, uBuyer, 1, "R-0001-0001", "Cemento CPC40 x 10 bolsas + ladrillos", "entregado", 201000, "2026-12-01 10:30:00");
  add("INSERT INTO delivery_notes (id, user_id, order_id, number, description, status, amount, created_at) VALUES (?,?,?,?,?,?,?,?)", 2, uBuyer2, 2, "R-0001-0002", "Hierro nervado 8 mm x 20 unidades", "entregado", 198000, "2026-12-02 12:00:00");

  // Factura de ejemplo: agrupa el remito R-0001-0001 de Lucía
  add("INSERT INTO invoices (id, user_id, number, total, created_at) VALUES (?,?,?,?,?)", 1, uBuyer, "F-0001-0001", 201000, "2026-12-04 09:00:00");
  add("INSERT INTO invoice_items (id, invoice_id, delivery_note_id, remito_number, description, amount) VALUES (?,?,?,?,?,?)", 1, 1, 1, "R-0001-0001", "Cemento CPC40 x 10 bolsas + ladrillos", 201000);
  add("UPDATE delivery_notes SET invoice_id = ? WHERE id = ?", 1, 1);

  add("INSERT INTO credit_notes (id, user_id, order_id, number, amount, reason, created_at) VALUES (?,?,?,?,?,?,?)", 1, uBuyer, 1, "NC-0001-0001", 12900, "Devolución de 1 bolsa de cemento (bolsa rota)", "2026-12-03 15:45:00");

  await db.batch(stmts);

  void uAdmin;
}
