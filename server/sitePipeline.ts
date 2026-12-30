export type SiteSegment =
  | 'burger'
  | 'coffee'
  | 'bakery'
  | 'pizza'
  | 'sushi'
  | 'restaurant'
  | 'barbershop'
  | 'streetwear'
  | 'dental'
  | 'petshop'
  | 'fitness'
  | 'realestate'
  | 'automotive'
  | 'music'
  | 'saas'
  | 'portfolio'
  | 'general';

export type SiteHeroArchetype =
  | 'split-editorial'
  | 'full-bleed-ember'
  | 'clean-clinical'
  | 'lookbook-grid'
  | 'bento-tech';

export interface SitePaletteSpec {
  mode: 'dark' | 'light' | 'warm-cream';
  bg: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  border: string;
}

export interface SiteBrief {
  segment: SiteSegment;
  businessName: string;
  tagline: string;
  subheadline: string;
  targetAudience: string;
  primaryGoal: string;
  primaryCta: string;
  secondaryCta: string;
  hoursOrBadge: string;
  heroArchetype: SiteHeroArchetype;
  displayFont: string;
  bodyFont: string;
  palette: SitePaletteSpec;
  categories: string[];
  offerings: Array<{
    cat: string;
    name: string;
    price: string;
    numPrice: number;
    desc: string;
  }>;
  highlights: Array<{ label: string; value: string }>;
  imageSearchSpec: {
    queries: string[];
    positiveKeywords: string[];
    negativeKeywords: string[];
  };
  sectionsOrder: string[];
  rawQuery: string;
}

export interface RawSearchedImage {
  url: string;
  title: string;
  source: 'Pinterest' | 'Google' | 'Bing';
}

export interface CuratedSiteAsset extends RawSearchedImage {
  role: 'hero' | 'offering' | 'gallery' | 'ambiance';
  relevanceScore: number;
}

export interface ImageRelevanceReport {
  approved: CuratedSiteAsset[];
  rejected: Array<{ url: string; title: string; reason: string }>;
}

interface SegmentBlueprint {
  pattern: RegExp;
  segment: SiteSegment;
  businessName: string;
  tagline: string;
  subheadline: string;
  targetAudience: string;
  primaryGoal: string;
  primaryCta: string;
  secondaryCta: string;
  hoursOrBadge: string;
  heroArchetype: SiteHeroArchetype;
  displayFont: string;
  bodyFont: string;
  palette: SitePaletteSpec;
  categories: string[];
  offerings: SiteBrief['offerings'];
  highlights: SiteBrief['highlights'];
  queries: string[];
  positiveKeywords: string[];
  negativeKeywords: string[];
  sectionsOrder: string[];
}

const SEGMENT_BLUEPRINTS: SegmentBlueprint[] = [
  {
    pattern: /\b(?:hamburgueria|hamb[uú]rguer(?:es)?|burger|lanchonete|smash\s*burger)\b/i,
    segment: 'burger',
    businessName: 'Brasa & Brioche',
    tagline: 'Smash burgers artesanais selados na brasa real',
    subheadline: 'Blends bovinos preparados todo dia, pão brioche tostado na manteiga e molhos autorais da casa.',
    targetAudience: 'Amantes de hambúrguer artesanal e pedidos de delivery noturno',
    primaryGoal: 'Montagem rápida de pedido e sacola para delivery ou retirada',
    primaryCta: 'Pedir Agora',
    secondaryCta: 'Ver Cardápio',
    hoursOrBadge: 'Ter–Dom · 18h às 23h45',
    heroArchetype: 'full-bleed-ember',
    displayFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    bodyFont: "'DM Sans', system-ui, sans-serif",
    palette: {
      mode: 'dark',
      bg: '#0c0a09',
      surface: '#171412',
      surfaceAlt: '#211c19',
      text: '#fafaf9',
      muted: '#a8a29e',
      accent: '#ea580c',
      accentText: '#ffffff',
      border: 'rgba(255,255,255,0.10)',
    },
    categories: ['Todos', 'Smash Burgers', 'Combos', 'Porções'],
    offerings: [
      { cat: 'Smash Burgers', name: 'Double Smash Brasa', price: 'R$ 36,90', numPrice: 36.9, desc: 'Dois discos 90g prensados na chapa, cheddar inglês e bacon defumado.' },
      { cat: 'Smash Burgers', name: 'Trufado da Casa', price: 'R$ 42,90', numPrice: 42.9, desc: 'Blend 180g, queijo brie derretido, cebola caramelizada e aioli trufado.' },
      { cat: 'Combos', name: 'Combo Brasa Completo', price: 'R$ 49,90', numPrice: 49.9, desc: 'Burger duplo + fritas rústicas com páprica + refrigerante artesanal.' },
      { cat: 'Porções', name: 'Fritas Cheddar & Bacon', price: 'R$ 28,90', numPrice: 28.9, desc: 'Batatas crocantes cobertas com creme de cheddar quente e cubos de bacon.' },
    ],
    highlights: [
      { label: 'Preparo Médio', value: '18 min' },
      { label: 'Avaliação Média', value: '4.9 ★' },
      { label: 'Blend Diário', value: '100% Angus' },
    ],
    queries: [
      'gourmet smash cheeseburger melted cheese brioche food',
      'artisan burger french fries restaurant closeup',
      'craft burger house kitchen grill flames',
    ],
    positiveKeywords: ['burger', 'cheeseburger', 'hamburger', 'fries', 'brioche', 'bacon', 'patty', 'grill', 'food', 'meal', 'lanche'],
    negativeKeywords: ['hoodie', 'sneaker', 'streetwear', 't-shirt', 'shirt', 'jeans', 'dress', 'shoes', 'apparel', 'fashion', 'dentist', 'tooth', 'dog', 'cat', 'puppy', 'pet', 'car', 'sedan', 'automotive'],
    sectionsOrder: ['hero', 'highlights', 'menu', 'craft', 'gallery', 'contact'],
  },
  {
    pattern: /\b(?:cafeteria|caf[eé]s?|espresso|cappuccino|coffee\s*shop)\b/i,
    segment: 'coffee',
    businessName: 'Aurora Torrefação',
    tagline: 'Grãos especiais de altitude e confeitaria fresca',
    subheadline: 'Microlotes brasileiros torrados semanalmente, métodos filtrados de precisão e pães folhados saindo do forno.',
    targetAudience: 'Pessoas que valorizam café especial, trabalho tranquilo e brunch artesanal',
    primaryGoal: 'Explorar o cardápio sazonal e reservar mesa ou pedido para retirada',
    primaryCta: 'Explorar Cardápio',
    secondaryCta: 'Nossa Torrefação',
    hoursOrBadge: 'Seg–Sáb · 07h30 às 20h',
    heroArchetype: 'split-editorial',
    displayFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    bodyFont: "'DM Sans', system-ui, sans-serif",
    palette: {
      mode: 'warm-cream',
      bg: '#140f0d',
      surface: '#1d1613',
      surfaceAlt: '#271e1a',
      text: '#f5efe8',
      muted: '#c4b5a6',
      accent: '#d97706',
      accentText: '#0f0a08',
      border: 'rgba(245,239,232,0.12)',
    },
    categories: ['Todos', 'Cafés', 'Filtrados', 'Confeitaria'],
    offerings: [
      { cat: 'Cafés', name: 'Espresso Duplo Cerrado', price: 'R$ 12,00', numPrice: 12.0, desc: 'Extração equilibrada com notas de chocolate 70% e caramelo torrado.' },
      { cat: 'Cafés', name: 'Iced Caramel Latte', price: 'R$ 18,50', numPrice: 18.5, desc: 'Leite vaporizado gelado, espresso duplo e calda artesanal da casa.' },
      { cat: 'Confeitaria', name: 'Croissant na Manteiga', price: 'R$ 16,00', numPrice: 16.0, desc: 'Massa francesa de fermentação lenta assada toda manhã.' },
      { cat: 'Filtrados', name: 'V60 Microlote Mantiqueira', price: 'R$ 22,00', numPrice: 22.0, desc: 'Método filtrado à mão com acidez cítrica suave e doçura prolongada.' },
    ],
    highlights: [
      { label: 'Pontuação SCA', value: '88+ pts' },
      { label: 'Torra Fresca', value: 'Semanal' },
      { label: 'Origens', value: '5 regiões' },
    ],
    queries: [
      'artisan coffee shop latte art espresso cup',
      'pour over v60 specialty coffee cafe table',
      'fresh baked butter croissant coffee pastry',
    ],
    positiveKeywords: ['coffee', 'espresso', 'latte', 'cafe', 'cappuccino', 'barista', 'croissant', 'pastry', 'cup', 'roast', 'cafeteria'],
    negativeKeywords: ['sneaker', 'hoodie', 'streetwear', 'burger', 'dentist', 'dog', 'puppy', 'car', 'sedan', 'soccer'],
    sectionsOrder: ['hero', 'story', 'menu', 'origins', 'gallery', 'contact'],
  },
  {
    pattern: /\b(?:padaria|confeitaria|bolo|doceria|croissant|bakery)\b/i,
    segment: 'bakery',
    businessName: 'Atelier Levain',
    tagline: 'Fermentação natural e doceria autoral todos os dias',
    subheadline: 'Fornadas quentes de hora em hora com farinhas selecionadas, manteiga de fazenda e chocolate de origem.',
    targetAudience: 'Clientes em busca de pães de fermentação natural e bolos para encomenda',
    primaryGoal: 'Consultar fornadas do dia e encomendar cestas e bolos',
    primaryCta: 'Ver Fornadas',
    secondaryCta: 'Encomendar Cesta',
    hoursOrBadge: 'Todos os dias · 06h30 às 20h30',
    heroArchetype: 'split-editorial',
    displayFont: "'Playfair Display', Georgia, serif",
    bodyFont: "'DM Sans', system-ui, sans-serif",
    palette: {
      mode: 'light',
      bg: '#faf6f0',
      surface: '#ffffff',
      surfaceAlt: '#f2eadf',
      text: '#231812',
      muted: '#6e5c50',
      accent: '#b45309',
      accentText: '#ffffff',
      border: 'rgba(35,24,18,0.11)',
    },
    categories: ['Todos', 'Pães', 'Folhados', 'Bolos'],
    offerings: [
      { cat: 'Pães', name: 'Sourdough Campagne 700g', price: 'R$ 32,00', numPrice: 32.0, desc: 'Casca caramelizada crocante e miolo úmido com 36h de fermentação.' },
      { cat: 'Folhados', name: 'Pain au Chocolat Belga', price: 'R$ 18,00', numPrice: 18.0, desc: 'Laminação em manteiga francesa recheada com duas barras de cacau.' },
      { cat: 'Bolos', name: 'Torta de Frutas Vermelhas', price: 'R$ 118,00', numPrice: 118.0, desc: 'Base sablée crocante, creme leve de baunilha e frutas frescas.' },
      { cat: 'Pães', name: 'Brioche Trançado', price: 'R$ 29,00', numPrice: 29.0, desc: 'Macio e aromático, ideal para café da manhã em família.' },
    ],
    highlights: [
      { label: 'Fermentação', value: '36 horas' },
      { label: 'Fornadas', value: 'A cada hora' },
      { label: 'Ingredientes', value: 'Zero conservantes' },
    ],
    queries: [
      'artisan bakery sourdough bread croissant pastry',
      'french patisserie cake bakery showcase',
      'fresh baked rustic bread flour bakery',
    ],
    positiveKeywords: ['bakery', 'bread', 'sourdough', 'croissant', 'pastry', 'cake', 'patisserie', 'loaf', 'baking'],
    negativeKeywords: ['hoodie', 'sneaker', 'streetwear', 'burger', 'dentist', 'dog', 'car', 'motorcycle'],
    sectionsOrder: ['hero', 'highlights', 'menu', 'gallery', 'contact'],
  },
  {
    pattern: /\b(?:pizzaria|pizza)\b/i,
    segment: 'pizza',
    businessName: 'Forno Napoli',
    tagline: 'Massa de 48h assada a 450°C no forno a lenha',
    subheadline: 'Tomates italianos San Marzano, mozzarella fior di latte fresca e borda leve perfeitamente tigrada.',
    targetAudience: 'Famílias e grupos que pedem pizza napolitana artesanal para entrega ou salão',
    primaryGoal: 'Escolher sabores e finalizar pedido de entrega rapidamente',
    primaryCta: 'Escolher Sabores',
    secondaryCta: 'Reservar Mesa',
    hoursOrBadge: 'Qua–Dom · 18h30 às 23h30',
    heroArchetype: 'full-bleed-ember',
    displayFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    bodyFont: "'DM Sans', system-ui, sans-serif",
    palette: {
      mode: 'dark',
      bg: '#0c0b0e',
      surface: '#16141a',
      surfaceAlt: '#211d26',
      text: '#f8fafc',
      muted: '#a1a1aa',
      accent: '#dc2626',
      accentText: '#ffffff',
      border: 'rgba(255,255,255,0.10)',
    },
    categories: ['Todos', 'Clássicas', 'Especiais', 'Doces'],
    offerings: [
      { cat: 'Clássicas', name: 'Margherita Verace', price: 'R$ 58,00', numPrice: 58.0, desc: 'San Marzano amassado à mão, fior di latte e manjericão fresco.' },
      { cat: 'Especiais', name: 'Pepperoni Hot Honey', price: 'R$ 68,00', numPrice: 68.0, desc: 'Pepperoni crocante, provolone defumado e fio de mel apimentado.' },
      { cat: 'Especiais', name: 'Burrata & Presunto Parma', price: 'R$ 74,00', numPrice: 74.0, desc: 'Burrata cremosa finalizada após o forno com rúcula selvagem.' },
      { cat: 'Doces', name: 'Pistache & Cacau 70%', price: 'R$ 54,00', numPrice: 54.0, desc: 'Ganache de chocolate belga e crocante de pistache tostado.' },
    ],
    highlights: [
      { label: 'Maturação', value: '48 horas' },
      { label: 'Forno a Lenha', value: '450 °C' },
      { label: 'Entrega', value: 'Em caixa térmica' },
    ],
    queries: [
      'neapolitan wood fired artisan pizza margherita',
      'pepperoni pizza wood oven basil melted cheese',
      'italian pizzeria pizza dough wood fired oven',
    ],
    positiveKeywords: ['pizza', 'margherita', 'pepperoni', 'oven', 'mozzarella', 'pizzeria', 'basil', 'crust'],
    negativeKeywords: ['sneaker', 'hoodie', 'streetwear', 'dentist', 'dog', 'car', 'laptop'],
    sectionsOrder: ['hero', 'highlights', 'menu', 'gallery', 'contact'],
  },
  {
    pattern: /\b(?:streetwear|roupa|moda|camiseta|moletom|t[eê]nis|sneakers|fashion|e-commerce|vestu[aá]rio)\b/i,
    segment: 'streetwear',
    businessName: 'Kinetic Lab',
    tagline: 'Silhuetas heavyweight 280gsm e drops numerados',
    subheadline: 'Modelagem boxy proprietária, malha estonada premium e peças funcionais desenhadas para a rua.',
    targetAudience: 'Público urbano jovem interessado em streetwear autoral e sneakers',
    primaryGoal: 'Navegar coleção por categoria e adicionar peças à sacola',
    primaryCta: 'Explorar Drop',
    secondaryCta: 'Guia de Medidas',
    hoursOrBadge: 'Drop 04 · Envio em 24h',
    heroArchetype: 'lookbook-grid',
    displayFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    bodyFont: "'DM Sans', system-ui, sans-serif",
    palette: {
      mode: 'dark',
      bg: '#08080c',
      surface: '#111118',
      surfaceAlt: '#191924',
      text: '#f4f4f6',
      muted: '#9ca3af',
      accent: '#e11d48',
      accentText: '#ffffff',
      border: 'rgba(255,255,255,0.11)',
    },
    categories: ['Todos', 'Camisetas', 'Moletons', 'Sneakers & Bags'],
    offerings: [
      { cat: 'Camisetas', name: 'Tee Boxy Heavyweight 280g', price: 'R$ 169,00', numPrice: 169.0, desc: 'Algodão penteado estonado com gola canelada dupla e serigrafia fosca.' },
      { cat: 'Moletons', name: 'Hoodie Obsidian Zip', price: 'R$ 349,00', numPrice: 349.0, desc: 'Moletom 420gsm sem felpa estruturado com zíper metálico bidirecional.' },
      { cat: 'Sneakers & Bags', name: 'Bag Crossbody Ripstop', price: 'R$ 199,00', numPrice: 199.0, desc: 'Nylon ripstop impermeável com múltiplos compartimentos modulares.' },
      { cat: 'Camisetas', name: 'Longsleeve Technical Grid', price: 'R$ 219,00', numPrice: 219.0, desc: 'Recortes anatômicos respiráveis e estampa refletiva nas costas.' },
    ],
    highlights: [
      { label: 'Gramatura', value: '280–420gsm' },
      { label: 'Troca Fácil', value: '30 dias' },
      { label: 'Produção', value: 'Lote limitado' },
    ],
    queries: [
      'urban streetwear hoodie fashion lookbook editorial',
      'minimalist streetwear clothing rack t-shirt studio',
      'modern urban sneakers streetwear style',
    ],
    positiveKeywords: ['streetwear', 'hoodie', 't-shirt', 'tee', 'fashion', 'apparel', 'sneaker', 'jacket', 'clothing', 'outfit', 'lookbook'],
    negativeKeywords: ['burger', 'cheeseburger', 'pizza', 'pasta', 'sushi', 'coffee', 'latte', 'dentist', 'tooth', 'dog', 'puppy', 'veterinary', 'food'],
    sectionsOrder: ['hero', 'lookbook', 'menu', 'highlights', 'contact'],
  },
  {
    pattern: /\b(?:odontologia|dentista|odonto|cl[ií]nica|est[eé]tica|m[eé]dic[oa]|fisioterapia|sa[uú]de)\b/i,
    segment: 'dental',
    businessName: 'Clínica Lumina Odonto',
    tagline: 'Odontologia digital de alta precisão e acolhimento humano',
    subheadline: 'Escaneamento 3D sem moldagens desconfortáveis, estética do sorriso natural e equipe especialista em um ambiente tranquilo.',
    targetAudience: 'Pacientes particulares em busca de implantes, lentes estéticas e prevenção',
    primaryGoal: 'Agendar avaliação clínica com transparência e confiança',
    primaryCta: 'Agendar Avaliação',
    secondaryCta: 'Conhecer Tratamentos',
    hoursOrBadge: 'CRO Ativo · Seg–Sáb 08h às 19h',
    heroArchetype: 'clean-clinical',
    displayFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    bodyFont: "'DM Sans', system-ui, sans-serif",
    palette: {
      mode: 'light',
      bg: '#f4f8fa',
      surface: '#ffffff',
      surfaceAlt: '#e8f1f5',
      text: '#0f1f2b',
      muted: '#4b6375',
      accent: '#0284c7',
      accentText: '#ffffff',
      border: 'rgba(15,31,43,0.10)',
    },
    categories: ['Todos', 'Estética', 'Implantes', 'Prevenção'],
    offerings: [
      { cat: 'Estética', name: 'Lentes & Facetas Naturais', price: 'Avaliação 3D', numPrice: 0, desc: 'Planejamento digital do sorriso com simulação antes do procedimento.' },
      { cat: 'Estética', name: 'Clareamento Supervisionado', price: 'Sessão Única', numPrice: 0, desc: 'Protocolo dessensibilizante com controle rigoroso de tonalidade.' },
      { cat: 'Implantes', name: 'Implante Guiado Digital', price: 'Minimamente Invasivo', numPrice: 0, desc: 'Cirurgia guiada por tomografia para recuperação rápida e precisa.' },
      { cat: 'Prevenção', name: 'Check-up Preventivo Completo', price: 'Escaneamento Incluso', numPrice: 0, desc: 'Limpeza ultrassônica, diagnóstico por imagem e plano anual.' },
    ],
    highlights: [
      { label: 'Escaneamento', value: 'Digital 3D' },
      { label: 'Pacientes', value: '+4.200 atendidos' },
      { label: 'Biossegurança', value: 'Protocolo integral' },
    ],
    queries: [
      'modern bright dental clinic dentist smile care',
      'minimal clean dental consultation room dentist',
      'confident healthy smile portrait dental aesthetics',
    ],
    positiveKeywords: ['dental', 'dentist', 'clinic', 'smile', 'teeth', 'tooth', 'orthodontic', 'medical', 'healthcare', 'doctor'],
    negativeKeywords: ['burger', 'pizza', 'food', 'fries', 'hoodie', 'sneaker', 'streetwear', 'dog', 'cat', 'car', 'gaming'],
    sectionsOrder: ['hero', 'highlights', 'treatments', 'gallery', 'contact'],
  },
  {
    pattern: /\b(?:pet\s*shop|petshop|cachorro|gato|veterin[aá]ri[ao]|banho\s+e\s+tosa|animal|pets)\b/i,
    segment: 'petshop',
    businessName: 'Pata & Cuidado Pet Studio',
    tagline: 'Banho, tosa sem estresse e clínica veterinária com carinho',
    subheadline: 'Box individuais silenciosos, cosméticos hipoalergênicos naturais e atendimento veterinário preventivo no mesmo endereço.',
    targetAudience: 'Tutores de cães e gatos que priorizam bem-estar e transparência',
    primaryGoal: 'Agendar horário de banho e tosa ou consulta veterinária',
    primaryCta: 'Agendar Horário',
    secondaryCta: 'Ver Serviços',
    hoursOrBadge: 'Seg–Sáb · 08h às 19h',
    heroArchetype: 'split-editorial',
    displayFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    bodyFont: "'DM Sans', system-ui, sans-serif",
    palette: {
      mode: 'light',
      bg: '#f7f8f5',
      surface: '#ffffff',
      surfaceAlt: '#eef2ea',
      text: '#17231b',
      muted: '#526559',
      accent: '#15803d',
      accentText: '#ffffff',
      border: 'rgba(23,35,27,0.10)',
    },
    categories: ['Todos', 'Banho & Tosa', 'Veterinária', 'Boutique Pet'],
    offerings: [
      { cat: 'Banho & Tosa', name: 'Banho Hidratante Calmante', price: 'R$ 75,00', numPrice: 75.0, desc: 'Shampoo vegano de aveia e camomila + secagem silenciosa.' },
      { cat: 'Banho & Tosa', name: 'Tosa Higiênica & Acabamento', price: 'R$ 95,00', numPrice: 95.0, desc: 'Corte na tesoura respeitando conforto e padrão da pelagem.' },
      { cat: 'Veterinária', name: 'Consulta & Vacinação', price: 'R$ 160,00', numPrice: 160.0, desc: 'Avaliação completa sem pressa com carteira digital de vacinas.' },
      { cat: 'Boutique Pet', name: 'Kit Passeio Ergonômico', price: 'R$ 129,00', numPrice: 129.0, desc: 'Peitoral respirável ajustável e guia com trava de segurança.' },
    ],
    highlights: [
      { label: 'Sem Gaiolas', value: '100% Livre' },
      { label: 'Vidro Panorâmico', value: 'Acompanhe ao vivo' },
      { label: 'Nota Tutores', value: '4.9 ★' },
    ],
    queries: [
      'happy golden retriever dog pet grooming studio',
      'cute dog bath veterinary pet care clinic',
      'happy cat and puppy dog pet shop',
    ],
    positiveKeywords: ['dog', 'puppy', 'cat', 'kitten', 'pet', 'grooming', 'veterinary', 'animal', 'retriever', 'poodle', 'paw'],
    negativeKeywords: ['car', 'sedan', 'automobile', 'vehicle', 'burger', 'pizza', 'sneaker', 'hoodie', 'dentist', 'laptop'],
    sectionsOrder: ['hero', 'highlights', 'menu', 'gallery', 'contact'],
  },
  {
    pattern: /\b(?:barbearia|barber|corte\s+masculino|barba|navalha)\b/i,
    segment: 'barbershop',
    businessName: 'Navalha Atelier',
    tagline: 'Visagismo masculino, navalha quente e precisão clássica',
    subheadline: 'Profissionais especialistas em degradê, barba terapia com óleos essenciais e atendimento pontual sem filas.',
    targetAudience: 'Homens que buscam corte preciso, barba alinhada e experiência relaxante',
    primaryGoal: 'Escolher serviço e reservar horário em menos de 1 minuto',
    primaryCta: 'Reservar Horário',
    secondaryCta: 'Tabela de Serviços',
    hoursOrBadge: 'Ter–Sáb · 09h às 21h',
    heroArchetype: 'full-bleed-ember',
    displayFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    bodyFont: "'DM Sans', system-ui, sans-serif",
    palette: {
      mode: 'dark',
      bg: '#0b0b0e',
      surface: '#141419',
      surfaceAlt: '#1c1c24',
      text: '#f4f4f5',
      muted: '#a1a1aa',
      accent: '#d97706',
      accentText: '#09090b',
      border: 'rgba(255,255,255,0.10)',
    },
    categories: ['Todos', 'Cabelo', 'Barba', 'Combos'],
    offerings: [
      { cat: 'Cabelo', name: 'Corte Visagismo & Navalha', price: 'R$ 65,00', numPrice: 65.0, desc: 'Análise de formato facial, degradê limpo e finalização matte.' },
      { cat: 'Barba', name: 'Barba Terapia Toalha Quente', price: 'R$ 50,00', numPrice: 50.0, desc: 'Vapor aromático, navalha precisa e balm hidratante.' },
      { cat: 'Combos', name: 'Combo Assinatura Completo', price: 'R$ 105,00', numPrice: 105.0, desc: 'Corte + barba terapia + esfoliação facial e bebida cortesia.' },
      { cat: 'Cabelo', name: 'Acabamento & Sobrancelha', price: 'R$ 30,00', numPrice: 30.0, desc: 'Manutenção rápida para eventos e semana corrida.' },
    ],
    highlights: [
      { label: 'Pontualidade', value: 'Hora marcada' },
      { label: 'Clientes Fiéis', value: '94% retorno' },
      { label: 'Avaliação', value: '4.9 ★' },
    ],
    queries: [
      'modern luxury barbershop haircut barber chair',
      'barber beard grooming hot towel classic shave',
      'mens fade haircut barbershop dark interior',
    ],
    positiveKeywords: ['barber', 'barbershop', 'haircut', 'beard', 'shave', 'grooming', 'scissors', 'razor'],
    negativeKeywords: ['burger', 'pizza', 'sneaker', 'dentist', 'dog', 'cat', 'car'],
    sectionsOrder: ['hero', 'highlights', 'menu', 'gallery', 'contact'],
  },
  {
    pattern: /\b(?:portf[oó]lio|portfolio|desenvolvedor|programador|designer|fot[oó]grafo|arquiteto|freelancer)\b/i,
    segment: 'portfolio',
    businessName: 'Studio Autoral',
    tagline: 'Produtos digitais, direção de arte e engenharia sob medida',
    subheadline: 'Projetos selecionados que unem tipografia clara, performance real em mobile e arquitetura escalável.',
    targetAudience: 'Fundadores, lideranças de produto e agências contratando projetos',
    primaryGoal: 'Apresentar estudos de caso e converter briefings qualificados',
    primaryCta: 'Iniciar Projeto',
    secondaryCta: 'Ver Estudos de Caso',
    hoursOrBadge: 'Disponível para Q1 · Remoto Global',
    heroArchetype: 'bento-tech',
    displayFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    bodyFont: "'DM Sans', system-ui, sans-serif",
    palette: {
      mode: 'dark',
      bg: '#08080c',
      surface: '#101018',
      surfaceAlt: '#171723',
      text: '#f3f2f4',
      muted: '#9693a0',
      accent: '#c83249',
      accentText: '#ffffff',
      border: 'rgba(255,255,255,0.10)',
    },
    categories: ['Todos', 'Produto Web', 'Design System', 'Consultoria'],
    offerings: [
      { cat: 'Produto Web', name: 'Aplicação Web Full-Stack', price: 'Sob Briefing', numPrice: 0, desc: 'Arquitetura end-to-end com foco em velocidade, SEO e experiência fluida.' },
      { cat: 'Design System', name: 'Identidade & UI System', price: 'Sob Briefing', numPrice: 0, desc: 'Tokens tipográficos, componentes documentados e prototipação interativa.' },
      { cat: 'Consultoria', name: 'Auditoria Performance & UX', price: 'Sprint 1 semana', numPrice: 0, desc: 'Otimização de Core Web Vitals, acessibilidade e conversão mobile.' },
      { cat: 'Produto Web', name: 'Landing Page de Lançamento', price: 'Sprint 5 dias', numPrice: 0, desc: 'Direção criativa exclusiva e deploy pronto para tráfego.' },
    ],
    highlights: [
      { label: 'Projetos Entregues', value: '38+' },
      { label: 'Core Web Vitals', value: '98/100' },
      { label: 'Resposta', value: 'Em até 24h' },
    ],
    queries: [
      'minimal dark developer workspace monitor coding',
      'modern creative studio desk architecture design',
      'minimalist interface design laptop workspace',
    ],
    positiveKeywords: ['workspace', 'desk', 'monitor', 'laptop', 'studio', 'minimal', 'architecture', 'design', 'coding', 'setup'],
    negativeKeywords: ['burger', 'pizza', 'sneaker', 'dentist', 'dog', 'cat'],
    sectionsOrder: ['hero', 'cases', 'services', 'gallery', 'contact'],
  },
  {
    pattern: /\b(?:saas|software|startup|tecnologia|ia\b|plataforma|app\b|dashboard|autom[aá]ç[aã]o)\b/i,
    segment: 'saas',
    businessName: 'Vortex Cloud',
    tagline: 'Automação operacional com velocidade e previsibilidade',
    subheadline: 'Centralize fluxos da equipe, monitore métricas em tempo real e integre APIs sem infraestrutura complexa.',
    targetAudience: 'Equipes de engenharia, operações e produto em empresas digitais',
    primaryGoal: 'Converter visitantes em demonstração ou teste gratuito',
    primaryCta: 'Começar Agora',
    secondaryCta: 'Ver Planos',
    hoursOrBadge: 'SLA 99.9% · LGPD Ready',
    heroArchetype: 'bento-tech',
    displayFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    bodyFont: "'DM Sans', system-ui, sans-serif",
    palette: {
      mode: 'dark',
      bg: '#070911',
      surface: '#0e1320',
      surfaceAlt: '#151c2e',
      text: '#f1f5f9',
      muted: '#94a3b8',
      accent: '#3b82f6',
      accentText: '#ffffff',
      border: 'rgba(148,163,184,0.16)',
    },
    categories: ['Todos', 'Starter', 'Growth', 'Enterprise'],
    offerings: [
      { cat: 'Starter', name: 'Plano Starter', price: 'R$ 99/mês', numPrice: 99.0, desc: 'Até 5 membros, 50 mil execuções mensais e webhooks inclusos.' },
      { cat: 'Growth', name: 'Plano Growth', price: 'R$ 249/mês', numPrice: 249.0, desc: 'Equipes ilimitadas, auditoria de logs e prioridade de fila.' },
      { cat: 'Enterprise', name: 'Plano Enterprise', price: 'Sob Medida', numPrice: 0, desc: 'Ambiente dedicado, SSO SAML e suporte técnico direto.' },
    ],
    highlights: [
      { label: 'Latência P95', value: '42 ms' },
      { label: 'Integrações', value: '60+ nativas' },
      { label: 'Uptime', value: '99.98%' },
    ],
    queries: [
      'dark modern software dashboard analytics screen',
      'minimal tech office team collaboration laptop',
      'server cloud data network abstract dark blue',
    ],
    positiveKeywords: ['software', 'dashboard', 'analytics', 'tech', 'office', 'laptop', 'server', 'interface', 'code'],
    negativeKeywords: ['burger', 'pizza', 'hoodie', 'sneaker', 'dentist', 'dog', 'cat'],
    sectionsOrder: ['hero', 'highlights', 'pricing', 'gallery', 'contact'],
  },
  {
    pattern: /\b(?:academia|fitness|muscula[cç][aã]o|crossfit|treino|pilates|personal)\b/i,
    segment: 'fitness',
    businessName: 'Apex Performance Club',
    tagline: 'Treinamento estruturado, força real e acompanhamento próximo',
    subheadline: 'Equipamentos biomecânicos de ponta, turmas reduzidas e avaliação física periódica para resultados consistentes.',
    targetAudience: 'Alunos que buscam constância, performance ou condicionamento físico',
    primaryGoal: 'Agendar aula experimental ou escolher plano de matrícula',
    primaryCta: 'Agendar Aula Grátis',
    secondaryCta: 'Conhecer Planos',
    hoursOrBadge: 'Seg–Dom · 05h30 às 23h',
    heroArchetype: 'full-bleed-ember',
    displayFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    bodyFont: "'DM Sans', system-ui, sans-serif",
    palette: {
      mode: 'dark',
      bg: '#090a0d',
      surface: '#12151c',
      surfaceAlt: '#1a1f29',
      text: '#f8fafc',
      muted: '#9ca3af',
      accent: '#10b981',
      accentText: '#052e16',
      border: 'rgba(255,255,255,0.11)',
    },
    categories: ['Todos', 'Musculação', 'Funcional', 'Planos'],
    offerings: [
      { cat: 'Planos', name: 'Passe Livre Performance', price: 'R$ 159/mês', numPrice: 159.0, desc: 'Acesso total em todos os horários + avaliação mensal inclusa.' },
      { cat: 'Funcional', name: 'Turmas de Condicionamento', price: 'R$ 199/mês', numPrice: 199.0, desc: 'Grupos de até 10 alunos com coaching técnico em tempo real.' },
      { cat: 'Musculação', name: 'Acompanhamento Semi-Personal', price: 'R$ 349/mês', numPrice: 349.0, desc: 'Periodização individualizada ajustada semana a semana.' },
    ],
    highlights: [
      { label: 'Área Útil', value: '1.400 m²' },
      { label: 'Acompanhamento', value: 'Avaliação 30d' },
      { label: 'Climatização', value: '100% renovado' },
    ],
    queries: [
      'modern dark gym fitness weights workout studio',
      'athlete strength training gym kettlebell',
      'minimal fitness club interior equipment',
    ],
    positiveKeywords: ['gym', 'fitness', 'workout', 'training', 'weights', 'barbell', 'athlete', 'exercise'],
    negativeKeywords: ['burger', 'pizza', 'cake', 'sneaker', 'dentist', 'dog', 'cat'],
    sectionsOrder: ['hero', 'highlights', 'menu', 'gallery', 'contact'],
  },
  {
    pattern: /\b(?:imobili[aá]ria|im[oó]veis|arquitetura|apartamento|casa\s+de\s+luxo|construtora)\b/i,
    segment: 'realestate',
    businessName: 'Vértice Imóveis & Arquitetura',
    tagline: 'Residências selecionadas com luz natural e planta inteligente',
    subheadline: 'Curadoria particular de imóveis residenciais e projetos autorais com assessoria jurídica e visita acompanhada.',
    targetAudience: 'Compradores e investidores buscando imóveis de médio e alto padrão',
    primaryGoal: 'Filtrar portfólio e agendar visita privativa',
    primaryCta: 'Agendar Visita',
    secondaryCta: 'Explorar Imóveis',
    hoursOrBadge: 'CRECI Ativo · Atendimento Personalizado',
    heroArchetype: 'split-editorial',
    displayFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    bodyFont: "'DM Sans', system-ui, sans-serif",
    palette: {
      mode: 'light',
      bg: '#f5f4f0',
      surface: '#ffffff',
      surfaceAlt: '#eae7df',
      text: '#1c1b18',
      muted: '#615d55',
      accent: '#1e293b',
      accentText: '#ffffff',
      border: 'rgba(28,27,24,0.12)',
    },
    categories: ['Todos', 'Apartamentos', 'Casas', 'Coberturas'],
    offerings: [
      { cat: 'Apartamentos', name: 'Residencial Jardins 142m²', price: 'R$ 1.850.000', numPrice: 0, desc: '3 suítes, varanda gourmet integrada e face norte permanente.' },
      { cat: 'Casas', name: 'Casa Pátio Contemporânea', price: 'R$ 2.690.000', numPrice: 0, desc: 'Pé-direito duplo, jardim interno privativo e marcenaria sob medida.' },
      { cat: 'Coberturas', name: 'Penthouse Terraço Verde', price: 'R$ 3.450.000', numPrice: 0, desc: 'Vista panorâmica 270°, área externa equipada e 3 vagas.' },
    ],
    highlights: [
      { label: 'Curadoria', value: '100% Verificados' },
      { label: 'Assessoria', value: 'Documentação Completa' },
      { label: 'Visitas', value: 'Agendamento Ágil' },
    ],
    queries: [
      'modern luxury architecture living room interior',
      'minimalist contemporary house exterior facade',
      'architectural apartment interior warm daylight',
    ],
    positiveKeywords: ['architecture', 'interior', 'house', 'apartment', 'living', 'room', 'building', 'home', 'facade', 'modern'],
    negativeKeywords: ['burger', 'pizza', 'sneaker', 'hoodie', 'dentist', 'dog', 'cat'],
    sectionsOrder: ['hero', 'highlights', 'menu', 'gallery', 'contact'],
  },
  {
    pattern: /\b(?:carros?|autom[oó]veis?|supercarros?|esportivos?|concession[aá]ria|motors?|ve[ií]culos?|bmw|porsche|ferrari|lamborghini|mercedes|mclaren|audi)\b/i,
    segment: 'automotive',
    businessName: 'Aurelia Motors',
    tagline: 'Engenharia de exceção e curadoria de superesportivos',
    subheadline: 'Showroom privado com procedência certificada, blindagem sob medida e atendimento de concierge para colecionadores exigentes.',
    targetAudience: 'Colecionadores, executivos e entusiastas de veículos de alto padrão',
    primaryGoal: 'Explorar o acervo selecionado e agendar experiência privada no showroom',
    primaryCta: 'Agendar Test-Drive',
    secondaryCta: 'Explorar Acervo',
    hoursOrBadge: 'Showroom Privado · Seg–Sáb 09h às 19h',
    heroArchetype: 'full-bleed-ember',
    displayFont: "'Space Grotesk', system-ui, sans-serif",
    bodyFont: "'DM Sans', system-ui, sans-serif",
    palette: {
      mode: 'dark',
      bg: '#08090c',
      surface: '#11131a',
      surfaceAlt: '#1a1d27',
      text: '#f8fafc',
      muted: '#9aa3b2',
      accent: '#d4af37',
      accentText: '#08090c',
      border: 'rgba(212,175,55,0.22)',
    },
    categories: ['Todos', 'Superesportivos', 'SUVs de Luxo', 'Clássicos'],
    offerings: [
      { cat: 'Superesportivos', name: 'Porsche 911 GT3 Touring', price: 'R$ 2.190.000', numPrice: 0, desc: 'Aspirado 4.0L de 510 cv, pacote Weissach e histórico integral de concessionária.' },
      { cat: 'Superesportivos', name: 'McLaren 720S Performance', price: 'R$ 3.450.000', numPrice: 0, desc: 'Monocoque em fibra de carbono, V8 biturbo e aerodinâmica ativa.' },
      { cat: 'SUVs de Luxo', name: 'Mercedes-AMG G 63', price: 'R$ 2.080.000', numPrice: 0, desc: 'Acabamento Manufaktur, V8 biturbo artesanal e blindagem nível III-A.' },
      { cat: 'Clássicos', name: 'Aston Martin Vantage V8', price: 'R$ 1.640.000', numPrice: 0, desc: 'Interior em couro aniline costurado à mão e escapamento em titânio.' },
    ],
    highlights: [
      { label: 'Curadoria', value: '100% Periciado' },
      { label: 'Entrega', value: 'Todo o Brasil' },
      { label: 'Atendimento', value: 'Concierge 1:1' },
    ],
    queries: [
      'luxury supercar sports car dark showroom studio',
      'porsche 911 mclaren ferrari exterior luxury automotive',
      'luxury car interior leather cockpit steering wheel',
    ],
    positiveKeywords: ['car', 'supercar', 'sports', 'porsche', 'ferrari', 'mclaren', 'lamborghini', 'mercedes', 'audi', 'bmw', 'coupe', 'showroom', 'automotive', 'vehicle'],
    negativeKeywords: ['burger', 'pizza', 'coffee', 'cake', 'bread', 'dentist', 'tooth', 'dog', 'cat', 'puppy', 'hoodie', 'sneaker', 'dress'],
    sectionsOrder: ['hero', 'highlights', 'menu', 'gallery', 'contact'],
  },
  {
    pattern: /\b(?:sushi|japon[eê]s[ao]?|sashimi|temaki|ramen|omakase|izakaya)\b/i,
    segment: 'sushi',
    businessName: 'Kuro Omakase',
    tagline: 'Corte preciso, peixe fresco do dia e ritual japonês',
    subheadline: 'Balcão intimista com degustação sazonal em 12 tempos, arroz shari temperado na temperatura exata e saquês selecionados.',
    targetAudience: 'Apreciadores da alta gastronomia japonesa e jantares especiais',
    primaryGoal: 'Reservar lugar no balcão omakase ou explorar o menu autoral',
    primaryCta: 'Reservar Balcão',
    secondaryCta: 'Ver Menu',
    hoursOrBadge: 'Ter–Dom · 19h às 23h30',
    heroArchetype: 'full-bleed-ember',
    displayFont: "'Playfair Display', Georgia, serif",
    bodyFont: "'DM Sans', system-ui, sans-serif",
    palette: {
      mode: 'dark',
      bg: '#0a0c10',
      surface: '#12161f',
      surfaceAlt: '#1a202c',
      text: '#f5f5f4',
      muted: '#9ca3af',
      accent: '#dc2626',
      accentText: '#ffffff',
      border: 'rgba(255,255,255,0.11)',
    },
    categories: ['Todos', 'Omakase', 'Niguiris', 'Combinados'],
    offerings: [
      { cat: 'Omakase', name: 'Degustação Kuro 12 Tempos', price: 'R$ 320,00', numPrice: 320, desc: 'Sequência guiada pelo itamae com peixes da estação e wasabi fresco ralado na hora.' },
      { cat: 'Niguiris', name: 'Dupla Otoro Trufado', price: 'R$ 74,00', numPrice: 74, desc: 'Barriga nobre de atum azul levemente maçaricada com tare artesanal.' },
      { cat: 'Combinados', name: 'Seleção do Chef 24 Peças', price: 'R$ 198,00', numPrice: 198, desc: 'Equilíbrio entre cortes brancos, salmão selvagem, atum e hossomakis especiais.' },
    ],
    highlights: [
      { label: 'Peixe Fresco', value: 'Pesca Diária' },
      { label: 'Balcão', value: '12 lugares' },
      { label: 'Carta', value: '18 saquês' },
    ],
    queries: [
      'luxury omakase sushi nigiri dark moody photography',
      'japanese chef preparing fresh sashimi sushi counter',
      'artisan sushi platter dark ceramic plate',
    ],
    positiveKeywords: ['sushi', 'nigiri', 'sashimi', 'omakase', 'japanese', 'ramen', 'tuna', 'salmon', 'chef'],
    negativeKeywords: ['car', 'burger', 'pizza', 'hoodie', 'sneaker', 'dentist', 'dog', 'cat'],
    sectionsOrder: ['hero', 'highlights', 'menu', 'gallery', 'contact'],
  },
  {
    pattern: /\b(?:restaurante|bistr[oô]|gastronomia|jantar|churrascaria|cantina|trattoria|massa)\b/i,
    segment: 'restaurant',
    businessName: 'Mesa & Lenha',
    tagline: 'Cozinha brasileira contemporânea feita no fogo lento',
    subheadline: 'Ingredientes sazonais de pequenos produtores, cortes maturados na brasa e carta de vinhos curada para noites memoráveis.',
    targetAudience: 'Casais, famílias e grupos buscando gastronomia autoral e ambiente acolhedor',
    primaryGoal: 'Explorar o cardápio sazonal e reservar mesa online',
    primaryCta: 'Reservar Mesa',
    secondaryCta: 'Ver Cardápio',
    hoursOrBadge: 'Ter–Dom · Almoço e Jantar',
    heroArchetype: 'split-editorial',
    displayFont: "'Playfair Display', Georgia, serif",
    bodyFont: "'DM Sans', system-ui, sans-serif",
    palette: {
      mode: 'warm-cream',
      bg: '#12100e',
      surface: '#1c1814',
      surfaceAlt: '#26201a',
      text: '#f8f5f0',
      muted: '#b8aa99',
      accent: '#c2410c',
      accentText: '#ffffff',
      border: 'rgba(248,245,240,0.12)',
    },
    categories: ['Todos', 'Entradas', 'Principais', 'Sobremesas'],
    offerings: [
      { cat: 'Entradas', name: 'Crudo de Robalo & Caju', price: 'R$ 58,00', numPrice: 58, desc: 'Leche de tigre cítrico, azeite de coentro e crocante de tapioca.' },
      { cat: 'Principais', name: 'Ancho Maturado na Brasa', price: 'R$ 124,00', numPrice: 124, desc: 'Servido com purê de mandioquinha assada e manteiga de ervas defumada.' },
      { cat: 'Sobremesas', name: 'Torta de Queijo da Canastra', price: 'R$ 42,00', numPrice: 42, desc: 'Base aerada caramelizada no forno com calda de goiabada cascão.' },
    ],
    highlights: [
      { label: 'Produtores', value: 'Origem Local' },
      { label: 'Adega', value: '90+ rótulos' },
      { label: 'Avaliação', value: '4.9 ★' },
    ],
    queries: [
      'fine dining restaurant dish plating warm moody lighting',
      'contemporary bistro dining room candlelit interior',
      'wood fire grilled steak gourmet restaurant',
    ],
    positiveKeywords: ['restaurant', 'dining', 'dish', 'chef', 'bistro', 'steak', 'food', 'wine', 'plate'],
    negativeKeywords: ['car', 'dentist', 'dog', 'cat', 'sneaker', 'hoodie', 'software'],
    sectionsOrder: ['hero', 'highlights', 'menu', 'gallery', 'contact'],
  },
  {
    pattern: /\b(?:m[uú]sica|est[uú]dio\s+musical|produtor|gravadora|banda|dj|beats|podcast|[aá]udio)\b/i,
    segment: 'music',
    businessName: 'Sonar Sound Lab',
    tagline: 'Produção musical, mixagem analógica e masterização de impacto',
    subheadline: 'Salas acusticamente tratadas, equipamentos híbridos de estúdio e engenheiros dedicados a transformar demos em lançamentos globais.',
    targetAudience: 'Artistas independentes, produtores, selos e criadores de conteúdo em áudio',
    primaryGoal: 'Agendar sessão de gravação ou solicitar pacote de mix e master',
    primaryCta: 'Agendar Sessão',
    secondaryCta: 'Ouvir Portfólio',
    hoursOrBadge: 'Estúdios A & B · Agendamento 24/7',
    heroArchetype: 'bento-tech',
    displayFont: "'Space Grotesk', system-ui, sans-serif",
    bodyFont: "'DM Sans', system-ui, sans-serif",
    palette: {
      mode: 'dark',
      bg: '#07070b',
      surface: '#101018',
      surfaceAlt: '#171724',
      text: '#f8fafc',
      muted: '#94a3b8',
      accent: '#06b6d4',
      accentText: '#041318',
      border: 'rgba(6,182,212,0.22)',
    },
    categories: ['Todos', 'Gravação', 'Mix & Master', 'Beats'],
    offerings: [
      { cat: 'Gravação', name: 'Diária Estúdio A (8h)', price: 'R$ 780,00', numPrice: 780, desc: 'Sala vocal isolada, pré-amplificadores valvulados e engenheiro assistente.' },
      { cat: 'Mix & Master', name: 'Pacote Single Completo', price: 'R$ 490,00', numPrice: 490, desc: 'Mixagem híbrida, master para streaming (Spotify/Apple) e até 3 revisões.' },
      { cat: 'Beats', name: 'Instrumental Exclusivo', price: 'R$ 650,00', numPrice: 650, desc: 'Arranjo autoral exclusivo com pistas separadas (stems WAV 24-bit).' },
    ],
    highlights: [
      { label: 'Lançamentos', value: '180+ faixas' },
      { label: 'Acústica', value: 'Sala Certificada' },
      { label: 'Entrega', value: 'Até 5 dias' },
    ],
    queries: [
      'recording studio mixing console neon dark music',
      'music producer condenser microphone vocal booth',
      'analog audio mixer studio desk dark lighting',
    ],
    positiveKeywords: ['music', 'studio', 'recording', 'audio', 'mixer', 'microphone', 'sound', 'dj', 'producer'],
    negativeKeywords: ['burger', 'pizza', 'car', 'dentist', 'dog', 'cat', 'dress'],
    sectionsOrder: ['hero', 'highlights', 'menu', 'gallery', 'contact'],
  },
];

function extractExplicitBrandName(rawQuery: string): string | null {
  const quoted = /["“«']([^"”»']{2,34})["”»']/.exec(rawQuery);
  if (quoted?.[1]?.trim()) return quoted[1].trim();
  const named = /\b(?:chamad[oa]|nome|marca)\s+(?:de\s+)?([A-ZÀ-Ú][\wÀ-ÿ&\s-]{1,28})/i.exec(rawQuery);
  if (named?.[1]?.trim()) return named[1].trim();
  return null;
}

export function buildStructuredSiteBrief(rawQuery: string): SiteBrief {
  const cleanQuery = (rawQuery || '')
    .replace(/^\/(?:site|pagina|webpage|landing)\s+/i, '')
    .trim();

  const matched = SEGMENT_BLUEPRINTS.find((bp) => bp.pattern.test(cleanQuery));
  const explicitBrand = extractExplicitBrandName(cleanQuery);

  if (matched) {
    return {
      segment: matched.segment,
      businessName: explicitBrand || matched.businessName,
      tagline: matched.tagline,
      subheadline: matched.subheadline,
      targetAudience: matched.targetAudience,
      primaryGoal: matched.primaryGoal,
      primaryCta: matched.primaryCta,
      secondaryCta: matched.secondaryCta,
      hoursOrBadge: matched.hoursOrBadge,
      heroArchetype: matched.heroArchetype,
      displayFont: matched.displayFont,
      bodyFont: matched.bodyFont,
      palette: matched.palette,
      categories: matched.categories,
      offerings: matched.offerings,
      highlights: matched.highlights,
      imageSearchSpec: {
        queries: matched.queries,
        positiveKeywords: matched.positiveKeywords,
        negativeKeywords: matched.negativeKeywords,
      },
      sectionsOrder: matched.sectionsOrder,
      rawQuery: cleanQuery || matched.tagline,
    };
  }

  const fillerWords = /^(?:um|uma|uns|umas|o|a|os|as|de|do|da|dos|das|para|pra|pro|com|sobre|em|no|na|nos|nas|que|site|p[aá]gina|landing|page|loja|web|app|moderno|moderna|bonito|bonita|lindo|linda|incr[ií]vel|completo|completa|profissional|elegante|top|novo|nova|cria|crie|criar|faz|fa[çc]a|fazer|gere|gerar|monte|montar|construa|construir|quero)$/i;
  const meaningfulTokens = cleanQuery
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !fillerWords.test(w));

  const topicLabel = meaningfulTokens.length > 0
    ? meaningfulTokens
        .slice(0, 3)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ')
    : 'Experiência Sob Medida';

  const fallbackName =
    explicitBrand ||
    (meaningfulTokens.length > 0
      ? meaningfulTokens
          .slice(0, 2)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
          .join(' ')
      : 'Atelier Prime');

  const safeTagline =
    meaningfulTokens.length > 0
      ? `${topicLabel} com direção autoral e presença marcante`
      : 'Experiência digital desenhada com clareza';

  return {
    segment: 'general',
    businessName: fallbackName,
    tagline: safeTagline,
    subheadline: `Apresentação curada para ${topicLabel.toLowerCase()}, combinando design editorial, navegação fluida e contato direto no celular e desktop.`,
    targetAudience: 'Visitantes procurando serviços e soluções de alta confiança',
    primaryGoal: 'Apresentar proposta de valor e gerar contatos qualificados',
    primaryCta: 'Falar Conosco',
    secondaryCta: 'Ver Soluções',
    hoursOrBadge: 'Atendimento Especializado · Seg–Sáb',
    heroArchetype: 'split-editorial',
    displayFont: "'Plus Jakarta Sans', system-ui, sans-serif",
    bodyFont: "'DM Sans', system-ui, sans-serif",
    palette: {
      mode: 'dark',
      bg: '#09090d',
      surface: '#12121a',
      surfaceAlt: '#1a1a25',
      text: '#f4f4f6',
      muted: '#9ca3af',
      accent: '#e11d48',
      accentText: '#ffffff',
      border: 'rgba(255,255,255,0.11)',
    },
    categories: ['Todos', 'Essencial', 'Completo', 'Sob Medida'],
    offerings: [
      {
        cat: 'Essencial',
        name: `${topicLabel} Essencial`,
        price: 'Sob Consulta',
        numPrice: 0,
        desc: `Atendimento direto para quem busca ${topicLabel.toLowerCase()}, com resposta rápida e suporte dedicado.`,
      },
      {
        cat: 'Completo',
        name: `${topicLabel} Completo`,
        price: 'Mais Escolhido',
        numPrice: 0,
        desc: `Solução completa de ${topicLabel.toLowerCase()}, do primeiro contato até a entrega final.`,
      },
      {
        cat: 'Sob Medida',
        name: 'Projeto Sob Medida',
        price: 'Personalizado',
        numPrice: 0,
        desc: `Estrutura flexível pensada para as necessidades específicas de quem procura ${topicLabel.toLowerCase()}.`,
      },
    ],
    highlights: [
      { label: 'Atendimento', value: 'Consultivo' },
      { label: 'Prazo Claro', value: 'Etapas reais' },
      { label: 'Qualidade', value: 'Sob medida' },
    ],
    imageSearchSpec: {
      queries: [
        `${meaningfulTokens.slice(0, 3).join(' ') || 'modern studio'} editorial photography`,
        `${meaningfulTokens.slice(0, 3).join(' ') || 'minimal brand'} workspace`,
      ],
      positiveKeywords: meaningfulTokens.map((w) => w.toLowerCase()),
      negativeKeywords: ['bikini', 'lingerie', 'meme', 'clipart', 'wallpaper-4k'],
    },
    sectionsOrder: ['hero', 'highlights', 'menu', 'gallery', 'contact'],
    rawQuery: cleanQuery || topicLabel,
  };
}

export function scoreAndFilterSiteImages(
  rawImages: RawSearchedImage[],
  brief: SiteBrief
): ImageRelevanceReport {
  const approved: CuratedSiteAsset[] = [];
  const rejected: Array<{ url: string; title: string; reason: string }> = [];
  const seenUrls = new Set<string>();

  const posTerms = brief.imageSearchSpec.positiveKeywords.map((t) => t.toLowerCase());
  const negTerms = brief.imageSearchSpec.negativeKeywords.map((t) => t.toLowerCase());

  for (const item of rawImages) {
    if (!item?.url || seenUrls.has(item.url)) continue;
    seenUrls.add(item.url);

    const haystack = `${item.title || ''} ${item.url}`.toLowerCase();

    const matchedNeg = negTerms.find((neg) => new RegExp(`\\b${neg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(haystack));
    if (matchedNeg) {
      rejected.push({
        url: item.url,
        title: item.title,
        reason: `Termo incompatível com segmento ${brief.segment} ("${matchedNeg}")`,
      });
      continue;
    }

    let keywordScore = 0;
    for (const pos of posTerms) {
      if (haystack.includes(pos)) keywordScore += 3;
    }
    let score = keywordScore;
    if (/pinimg\.com|pexels\.com|unsplash\.com|pixabay\.com/i.test(item.url)) {
      score += 1;
    }
    if (/\.(?:jpe?g|png|webp)(\?|$)/i.test(item.url)) {
      score += 1;
    }

    // Whenever the brief has a real topic/keyword list (virtually always, even with a single word),
    // the title or URL must actually mention one of those words. A trusted stock-photo domain or a
    // normal image extension is not evidence of relevance on its own — that gap let totally unrelated
    // photos (e.g. a biology diagram for a bike shop) slip through just because the query only had
    // one or two keywords, which used to skip this check entirely.
    if (posTerms.length > 0 && keywordScore === 0) {
      rejected.push({
        url: item.url,
        title: item.title,
        reason: `Sem correspondência semântica direta para ${brief.segment} (score=${score})`,
      });
      continue;
    }

    const idx = approved.length;
    const role: CuratedSiteAsset['role'] =
      idx === 0 ? 'hero' : idx <= 3 ? 'offering' : idx === 4 ? 'ambiance' : 'gallery';

    approved.push({
      ...item,
      role,
      relevanceScore: score,
    });
  }

  approved.sort((a, b) => b.relevanceScore - a.relevanceScore);
  return { approved: approved.slice(0, 8), rejected };
}

function escapeAttr(val: string): string {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function makeSegmentArtDataUri(brief: SiteBrief, label: string, subtitle: string): string {
  const safeLabel = label.replace(/[<>&"']/g, '').slice(0, 28);
  const safeSub = subtitle.replace(/[<>&"']/g, '').slice(0, 38);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 520"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${brief.palette.surface}"/><stop offset="100%" stop-color="${brief.palette.surfaceAlt}"/></linearGradient></defs><rect width="800" height="520" fill="url(#g)"/><circle cx="650" cy="110" r="150" fill="${brief.palette.accent}" fill-opacity="0.22"/><circle cx="150" cy="420" r="180" fill="${brief.palette.accent}" fill-opacity="0.10"/><rect x="48" y="330" width="704" height="140" rx="20" fill="${brief.palette.bg}" fill-opacity="0.82" stroke="${brief.palette.border}"/><text x="80" y="388" fill="${brief.palette.text}" font-family="system-ui,sans-serif" font-size="34" font-weight="800">${safeLabel}</text><text x="80" y="428" fill="${brief.palette.muted}" font-family="system-ui,sans-serif" font-size="18">${safeSub}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// Textless atmospheric backdrop used when a full-bleed hero has no remote photo yet,
// preventing ghost SVG text behind the real HTML hero headline and buttons.
function makeHeroBackdropDataUri(brief: SiteBrief): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${brief.palette.bg}"/><stop offset="55%" stop-color="${brief.palette.surface}"/><stop offset="100%" stop-color="${brief.palette.surfaceAlt}"/></linearGradient><radialGradient id="g1" cx="78%" cy="32%" r="48%"><stop offset="0%" stop-color="${brief.palette.accent}" stop-opacity="0.34"/><stop offset="100%" stop-color="${brief.palette.accent}" stop-opacity="0"/></radialGradient><radialGradient id="g2" cx="20%" cy="78%" r="42%"><stop offset="0%" stop-color="${brief.palette.accent}" stop-opacity="0.16"/><stop offset="100%" stop-color="${brief.palette.accent}" stop-opacity="0"/></radialGradient></defs><rect width="1280" height="720" fill="url(#bg)"/><rect width="1280" height="720" fill="url(#g1)"/><rect width="1280" height="720" fill="url(#g2)"/><path d="M0 540 Q320 420 680 510 T1280 410 L1280 720 L0 720 Z" fill="${brief.palette.accent}" fill-opacity="0.06"/><circle cx="960" cy="260" r="210" fill="none" stroke="${brief.palette.accent}" stroke-opacity="0.2" stroke-width="1.5"/><circle cx="960" cy="260" r="145" fill="none" stroke="${brief.palette.accent}" stroke-opacity="0.12" stroke-width="1"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function buildGoogleFontsHref(brief: SiteBrief): string {
  const families: string[] = [];
  const all = `${brief.displayFont} ${brief.bodyFont}`;
  if (/Playfair Display/i.test(all)) families.push('Playfair+Display:wght@500;700;800');
  if (/Space Grotesk/i.test(all)) families.push('Space+Grotesk:wght@500;600;700');
  if (/Plus Jakarta Sans/i.test(all)) families.push('Plus+Jakarta+Sans:wght@500;700;800');
  families.push('DM+Sans:wght@400;500;600;700');
  const unique = Array.from(new Set(families));
  return `https://fonts.googleapis.com/css2?${unique.map((f) => `family=${f}`).join('&')}&display=swap`;
}

export function buildAuthorialWebsiteFiles(
  brief: SiteBrief,
  approvedAssets: CuratedSiteAsset[] = []
): Array<{ path: string; content: string; type: 'html' | 'css' | 'js' }> {
  const { palette } = brief;
  const isFullBleed = brief.heroArchetype === 'full-bleed-ember';
  const fontsHref = buildGoogleFontsHref(brief);
  const heroPhoto = approvedAssets.find((a) => a.role === 'hero') || approvedAssets[0];
  const fallbackHero = isFullBleed
    ? makeHeroBackdropDataUri(brief)
    : makeSegmentArtDataUri(brief, brief.businessName, brief.hoursOrBadge);
  const heroImg = heroPhoto?.url || fallbackHero;
  const hasCommercialCart = brief.offerings.some((o) => o.numPrice > 0);

  const offeringsData = brief.offerings.map((item, idx) => {
    const asset = approvedAssets[idx + 1] || approvedAssets[idx % Math.max(1, approvedAssets.length)];
    return {
      id: idx + 1,
      cat: item.cat,
      name: item.name,
      price: item.price,
      numPrice: item.numPrice,
      desc: item.desc,
      image: asset?.url || makeSegmentArtDataUri(brief, item.name, item.cat),
      fallback: makeSegmentArtDataUri(brief, item.name, item.cat),
    };
  });

  const galleryAssets =
    approvedAssets.length > 0
      ? approvedAssets.slice(0, 6)
      : brief.offerings.map((o) => ({
          url: makeSegmentArtDataUri(brief, o.name, o.cat),
          title: o.name,
          source: 'Google' as const,
          role: 'gallery' as const,
          relevanceScore: 1,
        }));

  const cssVars = `:root {
  --bg: ${palette.bg};
  --surface: ${palette.surface};
  --surface-alt: ${palette.surfaceAlt};
  --text: ${palette.text};
  --muted: ${palette.muted};
  --accent: ${palette.accent};
  --accent-text: ${palette.accentText};
  --border: ${palette.border};
  --font-display: ${brief.displayFont};
  --font-body: ${brief.bodyFont};
}`;

  const stylesCss = `${cssVars}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--bg);
  color: var(--text);
  font-family: var(--font-body);
  line-height: 1.5;
  scroll-behavior: smooth;
  overflow-x: hidden;
}
h1, h2, h3 { font-family: var(--font-display); letter-spacing: -0.025em; margin: 0; }
a { color: inherit; text-decoration: none; }
.wrap { width: 100%; max-width: 1120px; margin: 0 auto; padding: 0 20px; }
.topbar {
  position: sticky; top: 0; z-index: 40;
  border-bottom: 1px solid var(--border);
  background: color-mix(in srgb, var(--bg) 88%, transparent);
  backdrop-filter: blur(12px);
}
.topbar-inner { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 64px; }
.brand { font-family: var(--font-display); font-size: 1.125rem; font-weight: 800; display: inline-flex; align-items: center; gap: 8px; }
.brand-dot { width: 10px; height: 10px; border-radius: 999px; background: var(--accent); display: inline-block; }
.nav { display: flex; align-items: center; gap: 18px; font-size: 0.875rem; color: var(--muted); }
.nav a:hover, .nav a.active { color: var(--text); font-weight: 600; }
.btn-primary {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  min-height: 44px; padding: 0 20px; border-radius: 12px; border: 0; cursor: pointer;
  background: var(--accent); color: var(--accent-text); font-weight: 700; font-size: 0.9rem;
}
.btn-secondary {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  min-height: 44px; padding: 0 18px; border-radius: 12px; cursor: pointer;
  background: var(--surface); color: var(--text); border: 1px solid var(--border); font-weight: 600; font-size: 0.9rem;
}
.badge {
  display: inline-flex; align-items: center; padding: 6px 12px; border-radius: 999px;
  font-size: 0.75rem; font-weight: 700; border: 1px solid var(--border);
  background: var(--surface); color: var(--accent);
}
.hero { padding: ${isFullBleed ? '0' : '40px 0 32px'}; }
.hero-grid { display: grid; gap: 28px; grid-template-columns: 1fr; align-items: center; }
@media (min-width: 860px) {
  .hero { padding: ${isFullBleed ? '0' : '64px 0 48px'}; }
  .hero-grid { grid-template-columns: ${brief.heroArchetype === 'lookbook-grid' ? '1.15fr 0.85fr' : brief.heroArchetype === 'clean-clinical' ? '0.96fr 1.04fr' : '1.05fr 0.95fr'}; gap: 40px; }
}
.hero-fullbleed {
  position: relative; min-height: min(76vh, 640px); display: flex; align-items: flex-end; overflow: hidden;
  border-bottom: 1px solid var(--border);
}
.hero-fullbleed-bg {
  position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block;
}
.hero-fullbleed-scrim {
  position: absolute; inset: 0;
  background: linear-gradient(180deg, rgba(8,9,12,0.36) 0%, rgba(8,9,12,0.68) 46%, var(--bg) 100%);
}
.hero-fullbleed-inner { position: relative; z-index: 2; padding: 72px 0 48px; max-width: 760px; }
.hero-clinical-strip {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px;
  margin-top: 28px;
}
.hero-clinical-pill {
  padding: 16px 18px; border-radius: 16px; background: var(--surface); border: 1px solid var(--border);
}
.hero-bento {
  display: grid; gap: 16px; grid-template-columns: 1fr;
}
@media (min-width: 860px) {
  .hero-bento { grid-template-columns: 1.35fr 0.95fr; grid-template-rows: auto auto; }
  .hero-bento-main { grid-row: span 2; }
}
.hero-bento-card {
  border-radius: 24px; border: 1px solid var(--border); background: var(--surface); padding: 28px;
}
.hero-title { font-size: clamp(2rem, 4.6vw, 3.55rem); font-weight: 800; line-height: 1.06; margin-top: 14px; }
.hero-sub { color: var(--muted); font-size: clamp(0.95rem, 1.8vw, 1.12rem); margin-top: 14px; max-width: 56ch; }
.hero-fullbleed .hero-sub { color: rgba(248,250,252,0.84); }
.hero-actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 24px; }
.hero-media {
  position: relative; border-radius: ${brief.heroArchetype === 'lookbook-grid' ? '8px' : '24px'}; overflow: hidden;
  border: 1px solid var(--border); background: var(--surface);
  aspect-ratio: ${brief.heroArchetype === 'lookbook-grid' ? '4 / 5' : '4 / 3'};
}
.hero-media img { width: 100%; height: 100%; object-fit: cover; display: block; }
.metrics {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px;
  margin-top: 24px; padding-top: 20px; border-top: 1px solid var(--border);
}
.metric-val { font-family: var(--font-display); font-size: 1.05rem; font-weight: 800; color: var(--text); }
.metric-lbl { font-size: 0.75rem; color: var(--muted); }
.section { padding: 36px 0; }
.section-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px; margin-bottom: 22px; }
.filter-row { display: flex; flex-wrap: wrap; gap: 8px; }
.chip {
  min-height: 38px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--border);
  background: var(--surface); color: var(--muted); font-size: 0.82rem; font-weight: 600; cursor: pointer;
}
.chip.active { background: var(--accent); color: var(--accent-text); border-color: transparent; }
.cards-grid { display: grid; gap: 18px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
.card {
  border-radius: 18px; border: 1px solid var(--border); background: var(--surface);
  overflow: hidden; display: flex; flex-direction: column;
}
.card-img { aspect-ratio: 16 / 10; background: var(--surface-alt); overflow: hidden; }
.card-img img { width: 100%; height: 100%; object-fit: cover; display: block; }
.card-body { padding: 16px; display: flex; flex-direction: column; flex: 1; gap: 8px; }
.card-top { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.card-cat { font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--accent); }
.card-price { font-size: 0.88rem; font-weight: 800; color: var(--text); }
.card-desc { font-size: 0.85rem; color: var(--muted); margin: 0; flex: 1; }
.gallery-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); }
.gallery-tile { border-radius: 16px; overflow: hidden; aspect-ratio: 4 / 3; border: 1px solid var(--border); background: var(--surface); }
.gallery-tile img { width: 100%; height: 100%; object-fit: cover; display: block; }
.contact-box {
  border-radius: 24px; border: 1px solid var(--border); background: var(--surface);
  padding: 26px; display: grid; gap: 22px; grid-template-columns: 1fr;
}
@media (min-width: 760px) { .contact-box { grid-template-columns: 1fr 1fr; align-items: center; } }
.input {
  width: 100%; min-height: 44px; padding: 10px 14px; border-radius: 12px;
  border: 1px solid var(--border); background: var(--bg); color: var(--text); font-size: 0.9rem;
}
.bag-bar {
  position: sticky; bottom: 14px; margin: 18px auto 0; max-width: 460px;
  border-radius: 16px; padding: 12px 16px; background: var(--surface-alt);
  border: 1px solid var(--border); display: none; align-items: center; justify-content: space-between; gap: 12px;
  box-shadow: 0 12px 32px rgba(0,0,0,0.35);
}
.bag-bar.visible { display: flex; }
@media (max-width: 640px) { .nav-hide-sm { display: none; } }
`;

  const appJs = `// ${brief.businessName} — Interactive Storefront & Navigation
(function () {
  var offerings = ${JSON.stringify(offeringsData)};
  var bagCount = 0;
  var bagTotal = 0;
  var activeCat = 'Todos';
  var hasPrices = ${JSON.stringify(hasCommercialCart)};

  var grid = document.getElementById('offeringsGrid');
  var filters = document.getElementById('categoryFilters');
  var bagBar = document.getElementById('bagBar');
  var bagSummary = document.getElementById('bagSummary');
  var contactForm = document.getElementById('contactForm');
  var contactFeedback = document.getElementById('contactFeedback');

  function formatMoney(v) {
    return 'R$ ' + v.toFixed(2).replace('.', ',');
  }

  function renderCards() {
    if (!grid) return;
    var list = activeCat === 'Todos' ? offerings : offerings.filter(function (o) { return o.cat === activeCat; });
    grid.innerHTML = '';
    list.forEach(function (item) {
      var card = document.createElement('article');
      card.className = 'card';

      var imgWrap = document.createElement('div');
      imgWrap.className = 'card-img';
      var img = document.createElement('img');
      img.src = item.image;
      img.alt = item.name;
      img.setAttribute('referrerpolicy', 'no-referrer');
      img.onerror = function () { this.src = item.fallback; this.onerror = null; };
      imgWrap.appendChild(img);

      var body = document.createElement('div');
      body.className = 'card-body';
      body.innerHTML =
        '<div class="card-top"><span class="card-cat">' + item.cat + '</span><span class="card-price">' + item.price + '</span></div>' +
        '<h3>' + item.name + '</h3>' +
        '<p class="card-desc">' + item.desc + '</p>';

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-secondary';
      btn.style.marginTop = '6px';
      btn.textContent = hasPrices ? 'Adicionar ao pedido' : 'Solicitar detalhes';
      btn.addEventListener('click', function () {
        if (hasPrices) {
          bagCount += 1;
          bagTotal += Number(item.numPrice || 0);
          if (bagBar && bagSummary) {
            bagBar.classList.add('visible');
            bagSummary.textContent = bagCount + (bagCount === 1 ? ' item · ' : ' itens · ') + formatMoney(bagTotal);
          }
        } else {
          var target = document.getElementById('contato');
          var msg = document.getElementById('leadMsg');
          if (msg) msg.value = 'Gostaria de informações sobre: ' + item.name;
          if (target) target.scrollIntoView({ behavior: 'smooth' });
        }
      });
      body.appendChild(btn);

      card.appendChild(imgWrap);
      card.appendChild(body);
      grid.appendChild(card);
    });
  }

  if (filters) {
    filters.querySelectorAll('button[data-cat]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeCat = btn.getAttribute('data-cat') || 'Todos';
        filters.querySelectorAll('button').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        renderCards();
      });
    });
  }

  if (contactForm && contactFeedback) {
    contactForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var nameEl = document.getElementById('leadName');
      var name = nameEl ? nameEl.value.trim() : '';
      contactFeedback.textContent = 'Recebemos seu contato' + (name ? ', ' + name : '') + '! Retornaremos em breve.';
      contactForm.reset();
    });
  }

  renderCards();
})();
`;

  const metricsHtml = brief.highlights
    .map(
      (h) => `<div><div class="metric-val">${escapeAttr(h.value)}</div><div class="metric-lbl">${escapeAttr(h.label)}</div></div>`
    )
    .join('');

  const heroSectionHtml =
    brief.heroArchetype === 'full-bleed-ember'
      ? `<section class="hero hero-fullbleed">
      <img class="hero-fullbleed-bg" src="${escapeAttr(heroImg)}" alt="${escapeAttr(brief.businessName)}" referrerpolicy="no-referrer" onerror="this.src='${escapeAttr(fallbackHero)}';this.onerror=null" />
      <div class="hero-fullbleed-scrim" aria-hidden="true"></div>
      <div class="wrap">
        <div class="hero-fullbleed-inner">
          <span class="badge">${escapeAttr(brief.hoursOrBadge)}</span>
          <h1 class="hero-title">${escapeAttr(brief.tagline)}</h1>
          <p class="hero-sub">${escapeAttr(brief.subheadline)}</p>
          <div class="hero-actions">
            <a href="#catalogo" class="btn-primary">${escapeAttr(brief.primaryCta)}</a>
            <a href="./sobre.html" class="btn-secondary">${escapeAttr(brief.secondaryCta)}</a>
          </div>
          <div class="metrics">${metricsHtml}</div>
        </div>
      </div>
    </section>`
      : brief.heroArchetype === 'bento-tech'
        ? `<section class="hero">
      <div class="wrap hero-bento">
        <div class="hero-bento-card hero-bento-main">
          <span class="badge">${escapeAttr(brief.hoursOrBadge)}</span>
          <h1 class="hero-title">${escapeAttr(brief.tagline)}</h1>
          <p class="hero-sub">${escapeAttr(brief.subheadline)}</p>
          <div class="hero-actions">
            <a href="#catalogo" class="btn-primary">${escapeAttr(brief.primaryCta)}</a>
            <a href="./sobre.html" class="btn-secondary">${escapeAttr(brief.secondaryCta)}</a>
          </div>
        </div>
        <div class="hero-media" style="aspect-ratio:16/10;">
          <img src="${escapeAttr(heroImg)}" alt="${escapeAttr(brief.businessName)}" referrerpolicy="no-referrer" onerror="this.src='${escapeAttr(fallbackHero)}';this.onerror=null" />
        </div>
        <div class="hero-bento-card" style="display:flex;flex-direction:column;justify-content:center;">
          <div class="metrics" style="margin-top:0;padding-top:0;border-top:0;">${metricsHtml}</div>
        </div>
      </div>
    </section>`
        : brief.heroArchetype === 'clean-clinical'
          ? `<section class="hero">
      <div class="wrap">
        <div class="hero-grid">
          <div class="hero-media">
            <img src="${escapeAttr(heroImg)}" alt="${escapeAttr(brief.businessName)}" referrerpolicy="no-referrer" onerror="this.src='${escapeAttr(fallbackHero)}';this.onerror=null" />
          </div>
          <div>
            <span class="badge">${escapeAttr(brief.hoursOrBadge)}</span>
            <h1 class="hero-title">${escapeAttr(brief.tagline)}</h1>
            <p class="hero-sub">${escapeAttr(brief.subheadline)}</p>
            <div class="hero-actions">
              <a href="#catalogo" class="btn-primary">${escapeAttr(brief.primaryCta)}</a>
              <a href="./sobre.html" class="btn-secondary">${escapeAttr(brief.secondaryCta)}</a>
            </div>
          </div>
        </div>
        <div class="hero-clinical-strip">
          ${brief.highlights
            .map(
              (h) => `<div class="hero-clinical-pill"><div class="metric-val">${escapeAttr(h.value)}</div><div class="metric-lbl">${escapeAttr(h.label)}</div></div>`
            )
            .join('')}
        </div>
      </div>
    </section>`
          : `<section class="hero">
      <div class="wrap hero-grid">
        <div>
          <span class="badge">${escapeAttr(brief.hoursOrBadge)}</span>
          <h1 class="hero-title">${escapeAttr(brief.tagline)}</h1>
          <p class="hero-sub">${escapeAttr(brief.subheadline)}</p>
          <div class="hero-actions">
            <a href="#catalogo" class="btn-primary">${escapeAttr(brief.primaryCta)}</a>
            <a href="./sobre.html" class="btn-secondary">${escapeAttr(brief.secondaryCta)}</a>
          </div>
          <div class="metrics">${metricsHtml}</div>
        </div>
        <div class="hero-media">
          <img src="${escapeAttr(heroImg)}" alt="${escapeAttr(brief.businessName)}" referrerpolicy="no-referrer" onerror="this.src='${escapeAttr(fallbackHero)}';this.onerror=null" />
        </div>
      </div>
    </section>`;

  const indexHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeAttr(brief.businessName)} — ${escapeAttr(brief.tagline)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="${escapeAttr(fontsHref)}" />
  <style id="loid-site-base">
    html,body{margin:0;padding:0;background:${palette.bg};color:${palette.text};}
  </style>
  <link rel="stylesheet" href="./assets/css/styles.css" />
</head>
<body>
  <header class="topbar">
    <div class="wrap topbar-inner">
      <a href="./index.html" class="brand">
        <span class="brand-dot" aria-hidden="true"></span>
        <span>${escapeAttr(brief.businessName)}</span>
      </a>
      <nav class="nav" aria-label="Navegação principal">
        <a href="./index.html" class="active">Início</a>
        <a href="#catalogo">${hasCommercialCart ? 'Cardápio & Catálogo' : 'Soluções'}</a>
        <a href="./sobre.html" class="nav-hide-sm">Sobre</a>
        <a href="#contato" class="btn-primary">${escapeAttr(brief.primaryCta)}</a>
      </nav>
    </div>
  </header>

  <main>
    ${heroSectionHtml}

    <section id="catalogo" class="section">
      <div class="wrap">
        <div class="section-head">
          <div>
            <h2>${hasCommercialCart ? 'Seleção em Destaque' : 'Serviços & Especialidades'}</h2>
            <p style="margin:6px 0 0;color:var(--muted);font-size:0.92rem;">Escolha uma categoria para filtrar ou iniciar seu atendimento.</p>
          </div>
          <div id="categoryFilters" class="filter-row">
            ${brief.categories
              .map(
                (cat, idx) =>
                  `<button type="button" data-cat="${escapeAttr(cat)}" class="chip${idx === 0 ? ' active' : ''}">${escapeAttr(cat)}</button>`
              )
              .join('')}
          </div>
        </div>

        <div id="offeringsGrid" class="cards-grid"></div>

        <div id="bagBar" class="bag-bar" aria-live="polite">
          <span id="bagSummary" style="font-weight:700;font-size:0.9rem;">0 itens</span>
          <a href="#contato" class="btn-primary" style="min-height:38px;padding:0 14px;font-size:0.82rem;">Finalizar</a>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        <h2 style="margin-bottom:16px;">Galeria</h2>
        <div class="gallery-grid">
          ${galleryAssets
            .map(
              (img) => `<div class="gallery-tile">
            <img src="${escapeAttr(img.url)}" alt="${escapeAttr(img.title || brief.businessName)}" referrerpolicy="no-referrer" onerror="this.src='${escapeAttr(fallbackHero)}';this.onerror=null" />
          </div>`
            )
            .join('')}
        </div>
      </div>
    </section>

    <section id="contato" class="section">
      <div class="wrap">
        <div class="contact-box">
          <div>
            <span class="badge">${escapeAttr(brief.businessName)}</span>
            <h2 style="margin-top:12px;font-size:1.65rem;">${escapeAttr(brief.primaryCta)} com a ${escapeAttr(brief.businessName)}</h2>
            <p style="color:var(--muted);font-size:0.92rem;margin-top:8px;">
              ${escapeAttr(brief.primaryGoal)}. Envie seus dados para atendimento direto.
            </p>
          </div>
          <form id="contactForm" style="display:grid;gap:10px;">
            <input id="leadName" class="input" type="text" required placeholder="Seu nome" aria-label="Seu nome" />
            <input id="leadMsg" class="input" type="text" required placeholder="Como podemos ajudar?" aria-label="Mensagem" />
            <button type="submit" class="btn-primary">${escapeAttr(brief.primaryCta)}</button>
            <p id="contactFeedback" style="margin:0;font-size:0.82rem;color:var(--accent);" aria-live="polite"></p>
          </form>
        </div>
      </div>
    </section>
  </main>

  <footer style="border-top:1px solid var(--border);padding:24px 0;text-align:center;color:var(--muted);font-size:0.82rem;">
    <div class="wrap">${escapeAttr(brief.businessName)} · ${escapeAttr(brief.hoursOrBadge)}</div>
  </footer>
  <script src="./assets/js/app.js"></script>
</body>
</html>`;

  const sobreHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Sobre — ${escapeAttr(brief.businessName)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="${escapeAttr(fontsHref)}" />
  <style id="loid-site-base">
    html,body{margin:0;padding:0;background:${palette.bg};color:${palette.text};}
  </style>
  <link rel="stylesheet" href="./assets/css/styles.css" />
</head>
<body>
  <header class="topbar">
    <div class="wrap topbar-inner">
      <a href="./index.html" class="brand">
        <span class="brand-dot" aria-hidden="true"></span>
        <span>${escapeAttr(brief.businessName)}</span>
      </a>
      <nav class="nav">
        <a href="./index.html">Início</a>
        <a href="./sobre.html" class="active">Sobre</a>
        <a href="./index.html#contato" class="btn-primary">${escapeAttr(brief.primaryCta)}</a>
      </nav>
    </div>
  </header>

  <main class="section">
    <div class="wrap hero-grid">
      <div>
        <span class="badge">Nossa História</span>
        <h1 class="hero-title" style="font-size:clamp(1.7rem,3.6vw,2.6rem);">${escapeAttr(brief.businessName)}</h1>
        <p class="hero-sub">${escapeAttr(brief.subheadline)}</p>
        <p class="hero-sub">Público principal: ${escapeAttr(brief.targetAudience)}.</p>
        <div class="hero-actions">
          <a href="./index.html" class="btn-primary">Voltar ao Início</a>
          <a href="./index.html#contato" class="btn-secondary">Falar com a Equipe</a>
        </div>
      </div>
      <div class="hero-media">
        <img src="${escapeAttr(heroImg)}" alt="${escapeAttr(brief.businessName)}" referrerpolicy="no-referrer" onerror="this.src='${escapeAttr(fallbackHero)}';this.onerror=null" />
      </div>
    </div>
  </main>

  <footer style="border-top:1px solid var(--border);padding:24px 0;text-align:center;color:var(--muted);font-size:0.82rem;">
    <div class="wrap">${escapeAttr(brief.businessName)} · Todos os direitos reservados</div>
  </footer>
</body>
</html>`;

  return [
    { path: 'index.html', content: indexHtml, type: 'html' },
    { path: 'sobre.html', content: sobreHtml, type: 'html' },
    { path: 'assets/css/styles.css', content: stylesCss, type: 'css' },
    { path: 'assets/js/app.js', content: appJs, type: 'js' },
  ];
}
