---
name: apply-design
description: Canonical TeuFit design system reference (Figma "TeuFit" style guide). Apply before finalising any component, page, or CSS change — covers primitive + semantic tokens, typography, spacing/radius, component catalog, usage rules, interaction states, accessibility, anti-patterns, and review checklist.
compatibility: Designed for Claude Code on the treinoway-web project
---

Review every UI change in the current task against all sections below. Fix violations before finishing.

**Source of truth:** Figma file "TeuFit" (style guide frames: Tipografia, Colors, Status, Tokens & Variáveis, Regras de uso, Componentes). Screenshots of each frame live in `reference/` next to this file — open them when a visual detail is ambiguous:

| File | Frame |
|---|---|
| `reference/01-typography.png` | Tipografia |
| `reference/02-colors.png` | Colors (Brand-Primary, Brand-Secondary, Neutral) |
| `reference/03-status-colors.png` | Status (Green, Red, Yellow) |
| `reference/04-semantic-tokens.png` | Tokens & Variáveis — semantic color tokens |
| `reference/05-spacing-radius-effects.png` | Spacing, radius, effects, typeface, primitive ramps |
| `reference/06-usage-rules.png` | Regras de uso |
| `reference/07-components.png` | Componentes |

**Brand:** TeuFit — "menos é mais." Light, calm, acolhedor. Whitespace is the main separator; color is reserved for meaning (brand, action, status). Voice: proximidade, clareza, eficiência.

**Only the tokens in this document are allowed in new or touched code.** The old families (`--md-*`, `--color-*`, `--brand-*`, `--stadium-*`, `--shadow-brand-*`, `--radius-brand`, `--radius-stat`, `--font-*-size`) are gone from `src/index.css`; never bring them back.

**Guard:** `src/designTokens.guard.test.js` fails on any legacy or primitive variable, hex colour outside `:root`, weight other than 400/600/700, or font size outside `--font-size-*`, in `src/index.css` and in inline styles. A size exception needs `/* deviation: reason */` on the line above.

---

## 1. Regras de uso (non-negotiable)

Verbatim from the Figma "Regras de uso" frame:

1. **Laranja (`action/secondary`) só no CTA de conversão** (WhatsApp). Nunca em badges, ícones, decoração ou gráficos.
2. **Sempre tokens SEMANTIC**; nunca hex solto nem PRIMITIVE direto.
3. **Espaço em branco é o separador principal**; borda ou fundo só quando o espaço não basta.
4. **Sombra só em overlays** (tooltip, dropdown, modal) via `Shadow/Overlay`; **nunca em cards**.
5. **Nunito Sans apenas Regular (400), SemiBold (600) e Bold (700)**; Medium (500) proibido. (Light/ExtraBold/Black também não fazem parte da escala.)
6. **Botões em caixa baixa com inicial maiúscula** ("Criar rotina"). Nunca UPPERCASE.
7. **Status sempre com par fundo + texto**: `feedback/*-bg` + `feedback/*-text`.
8. **Ícones**: instância do componente "ICON"; o magenta `#FF00FF` é placeholder e nunca vai para produção. No código: `lucide-react` (§5).
9. **Nunca usar faixas ou barras laterais coloridas para indicar status**; usar Badge.
10. **Gráficos usam apenas tokens `chart/*`.**
11. **`radius/full` só em avatares, pills, badges e toggles** — nunca cards ou containers.

Engineering rules that sit on top:

- **Mobile-first** — base styles target 375px; add complexity via `min-width: 768px` and `min-width: 1024px`. Never `max-width` breakpoints.
- **Touch targets** ≥ 44×44px on mobile; ≥ 40px acceptable on desktop.
- **Zero inline styles** (`style={{}}`) except computed dynamic values (e.g. a progress width). Every visual value comes from a class in `src/index.css` using `var(--*)`.
- **Classes before new CSS** — check `src/index.css` before creating a class; extend with BEM modifiers.
- **Never** `window.confirm`, `window.location.href` for internal nav, or `fetch`. Use the confirm dialog (§4.16), `useNavigate()`, `src/api/axios.js`.
- **UI text** in pt-BR (glossary §7). Code in English.

---

## 2. Tokens

Two layers, mirroring Figma variables:

- **PRIMITIVE** — raw values (hex, px). Full color ramps + spacing scale. **Never referenced from component CSS.** Only semantic tokens point at them.
- **SEMANTIC** — usage-named aliases to primitives (`background/default`, `text/primary`…). **The only layer components use.**

### 2.1 CSS naming

Figma variable path → CSS custom property: replace `/` with `-`, prefix `--`.

| Figma | CSS |
|---|---|
| `background/surface-elevated` | `--background-surface-elevated` |
| `action/primary/hover` | `--action-primary-hover` |
| `feedback/success-text` | `--feedback-success-text` |
| `spacing/2xl` | `--spacing-2xl` |
| `radius/full` | `--radius-full` |
| Primitive `Brand-Primary/500` | `--primitive-primary-500` |
| Primitive `Neutral/overlay` | `--primitive-neutral-overlay` |

Primitives use the `--primitive-*` prefix so a component referencing one is obvious in review.

### 2.2 Primitive color ramps

Lower number = lighter. Don't use directly — reference via semantic tokens.

**Brand-Primary** (azul institucional; 500 = cor da marca)

| 50 | 100 | 200 | 300 | 400 | **500** | 600 | 700 | 800 |
|---|---|---|---|---|---|---|---|---|
| `#EFF6FF` | `#DBEAFE` | `#BFDBFE` | `#93C5FD` | `#3B82F6` | **`#1054B2`** | `#0A4294` | `#0D47A1` | `#07285C` |

**Brand-Secondary** (laranja de destaque; 400 = CTA de conversão, 500 = cor do logo)

| 50 | 100 | 200 | 300 | **400** | 500 | 600 | 700 | 800 |
|---|---|---|---|---|---|---|---|---|
| `#FFF3E0` | `#FFE0B2` | `#FFCC80` | `#FFA726` | **`#FF9100`** | `#FF6F00` | `#E65100` | `#BF360C` | `#A72D0B` |

**Neutral** (base para texto, fundos, bordas, desabilitado)

| 0 | 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | overlay |
|---|---|---|---|---|---|---|---|---|---|---|
| `#FFFFFF` | `#F7F7F7` | `#F0F2F5` | `#E1E5EA` | `#BCC1CB` | `#797E8A` | `#505663` | `#2E333D` | `#1B1E24` | `#121416` | `#121416` @ 50% |

**Status ramps** (100 fundos, 300 ícones/preenchimentos, 400 texto sobre fundos de feedback)

| | 100 | 200 | 300 | 400 | 500 |
|---|---|---|---|---|---|
| Green | `#DEF9CC` | `#8CE563` | `#24A148` | `#197B35` | `#105323` |
| Red | `#FFF5F5` | `#F48787` | `#E22828` | `#901111` | `#3B0505` |
| Yellow | `#FFF7E0` | `#FFE19A` | `#F9AF27` | `#7B5613` | `#3C2A09` |

### 2.3 Semantic color tokens

**`background/*`** — fundos e superfícies

| Token | → Primitive | Use |
|---|---|---|
| `--background-default` | Neutral/100 | Fundo geral da aplicação |
| `--background-surface` | Neutral/0 | Cards e containers |
| `--background-surface-elevated` | Neutral/50 | Áreas internas de cards (caixas de KPI, gráfico, busca) |
| `--background-brand` | Brand-Primary/500 | Fundos com identidade da marca |
| `--background-brand-subtle` | Brand-Primary/50 | Item de navegação ativo, avatar, badge de marca |
| `--background-inverse` | Neutral/800 | Tooltips |
| `--background-overlay` | Neutral/overlay | Scrim de modais |

**`text/*`**

| Token | → Primitive | Use |
|---|---|---|
| `--text-primary` | Neutral/800 | Texto principal, títulos e corpo |
| `--text-secondary` | Neutral/500 | Texto auxiliar, descrições |
| `--text-tertiary` | Neutral/400 | Menor importância, placeholders |
| `--text-disabled` | Neutral/300 | Estado desabilitado |
| `--text-inverse` | Neutral/50 | Texto sobre fundos escuros (inclui botão primary) |
| `--text-brand` | Brand-Primary/600 | Texto com identidade de marca |
| `--text-link` | Brand-Primary/500 | Links e textos clicáveis |
| `--text-on-secondary` | Neutral/800 | Texto sobre o laranja de conversão |

**`border/*`**

| Token | → Primitive | Use |
|---|---|---|
| `--border-default` | Neutral/200 | Bordas padrão de inputs e cards |
| `--border-subtle` | Neutral/100 | Divisores sutis entre seções |
| `--border-strong` | Neutral/400 | Bordas com maior destaque |
| `--border-focus` | Brand-Primary/400 | Anel de foco (teclado) |
| `--border-error` | Red/300 | Borda de campo com erro |

**`action/primary/*`** — botões e ações principais

| Token | → Primitive |
|---|---|
| `--action-primary-default` | Brand-Primary/500 |
| `--action-primary-hover` | Brand-Primary/600 |
| `--action-primary-pressed` | Brand-Primary/700 |
| `--action-primary-disabled` | Neutral/200 |

**`action/secondary/*`** — **exclusivo do CTA de conversão (WhatsApp)**

| Token | → Primitive |
|---|---|
| `--action-secondary-default` | Brand-Secondary/400 |
| `--action-secondary-hover` | Brand-Secondary/500 |
| `--action-secondary-pressed` | Brand-Secondary/600 |
| `--action-secondary-disabled` | Neutral/200 |

**`feedback/*`** — `success|warning|error|info` = ícones/preenchimentos (**nunca texto**); `*-bg` = fundo; `*-text` = texto sobre o `*-bg` (contraste AA)

| Tone | Base (ícone) | `-bg` | `-text` |
|---|---|---|---|
| success | Green/300 | Green/100 | Green/400 |
| warning | Yellow/300 | Yellow/100 | Yellow/400 |
| error | Red/300 | Red/100 | Red/400 |
| info | Brand-Primary/300 | Brand-Primary/50 | Brand-Primary/600 |

CSS: `--feedback-success`, `--feedback-success-bg`, `--feedback-success-text`, … (same for `warning`, `error`, `info`).

**`icon/*`**

| Token | → Primitive | Use |
|---|---|---|
| `--icon-default` | Neutral/600 | Ícones padrão de interface |
| `--icon-brand` | Brand-Primary/500 | Ícones com identidade de marca |
| `--icon-inverse` | Neutral/50 | Ícones sobre fundos escuros |
| `--icon-disabled` | Neutral/300 | Ícones desabilitados |

**`chart/*`** — únicos tokens permitidos em gráficos

| Token | → Primitive | Use |
|---|---|---|
| `--chart-sv-full` | Brand-Primary/500 | Sessão completa no gráfico de volume (barra sólida; também a borda da parcial) |
| `--chart-sv-cut` | Brand-Primary/200 | Sessão parcial (preenchimento claro + borda 1px `--chart-sv-full`) |
| `--chart-abandoned` | Neutral/400 | Sessão abandonada (contorno tracejado, sem preenchimento, + ícone `X`) |
| `--chart-track` | Neutral/200 | Marca de linha de base em dias sem treino |
| `--chart-fat` | Yellow/300 | Lipídio, o terceiro macronutriente (proteína usa `sv-full`, carboidrato usa `sv-cut`) |
| `--chart-effort-1` … `--chart-effort-5` | — | Faixas de esforço do cardio, sempre com o nome da faixa ao lado |

Status no gráfico de volume é codificado por **forma** (sólida / clara + borda / tracejada + ×) sobre um único matiz — nunca vermelho × verde.

### 2.4 Spacing

| Token | Value | Use |
|---|---|---|
| `--spacing-2xs` | 2px | Micro-espaçamento (ícones inline, badges) |
| `--spacing-xs` | 4px | Mínimo entre elementos compactos |
| `--spacing-sm` | 8px | Interno de componentes pequenos |
| `--spacing-md` | 12px | Padrão de componentes |
| `--spacing-lg` | 16px | Entre grupos de elementos |
| `--spacing-xl` | 24px | Entre seções menores |
| `--spacing-2xl` | 32px | Entre blocos de conteúdo |
| `--spacing-3xl` | 40px | Margens de seção |
| `--spacing-4xl` | 48px | Separação ampla entre seções |
| `--spacing-5xl` | 64px | Máximo espaçamento de layout |

Page padding: mobile `--spacing-lg` (16) → tablet `--spacing-xl` (24) → desktop `--spacing-2xl` (32).

### 2.5 Radius

| Token | Value | Use |
|---|---|---|
| `--radius-none` | 0 | Tabelas, divisores |
| `--radius-sm` | 4px | Badges internos, tags, segmentos |
| `--radius-md` | 8px | Botões, inputs, itens de navegação |
| `--radius-lg` | 12px | Cards internos e itens de lista |
| `--radius-xl` | 16px | Cards de seção |
| `--radius-full` | 999px | **Somente** avatares, pills, badges, toggles |

### 2.6 Effects

| Token | Value | Use |
|---|---|---|
| `--shadow-overlay` | `0 8px 24px` `#121416` @ 12% | **Só** tooltip, dropdown, modal/bottom-sheet. Nunca cards. |
| `--focus-ring` | `0 0 0 2px var(--background-surface), 0 0 0 4px var(--border-focus)` | `:focus-visible` em todo elemento interativo |

### 2.7 Typography

Typeface: `--font-family-brand: 'Nunito Sans', system-ui, sans-serif` (Figma `Typeface/Brand`). One family, three weights only: **400 / 600 / 700**.

| Style (Figma) | Weight | Size / line-height | CSS class | Use |
|---|---|---|---|---|
| Display | Bold 700 | 48 / 120% | `.type-display` | Hero numbers, landing moments (rare in app) |
| Heading/H1 | Bold 700 | 32 / 120% | `.type-h1` | Page title |
| Heading/H2 | Bold 700 | 24 / 120% | `.type-h2` | Section title; KPI/metric values |
| Heading/H3 | SemiBold 600 | 20 / 120% | `.type-h3` | Card/sub-section title |
| Heading/H4 | Bold 700 | 16 / 120% | `.type-h4` | Small group title, list item name |
| Body/Large | Regular 400 | 16 / 150% | `.type-body-lg` | Emphasized paragraphs |
| Body/Large Strong | SemiBold 600 | 16 / 150% | `.type-body-lg-strong` | |
| Body/Default | Regular 400 | 14 / 150% | `.type-body` | **Default body text** |
| Body/Default Strong | SemiBold 600 | 14 / 150% | `.type-body-strong` | Labels, emphasized inline |
| Button/LG | Bold 700 | 16 / 150% | (inside `.btn--lg`) | Large buttons |
| Button/MD | Bold 700 | 14 / 150% | (inside `.btn`) | Default buttons |
| Caption | Regular 400 | 12 / 140% | `.type-caption` | Meta, helper text, support text |
| Caption/Strong | Bold 700 | 12 / 140% | `.type-caption-strong` | Field labels, tags |
| OVERLINE | Bold 700 | 12 / 140%, UPPERCASE | `.type-overline` | KPI labels, status badges, date-block weekday/month |

Size tokens: `--font-size-48|32|24|20|16|14|12`, line-heights `--line-height-tight` (1.2), `--line-height-caption` (1.4), `--line-height-body` (1.5). Numbers that compare across rows (adherence %, kg, counts in tables) also get `font-variant-numeric: tabular-nums`.

Default text color: `--text-primary`; secondary info `--text-secondary`; never lighter than `--text-tertiary` for anything users must read.

### 2.8 Breakpoints & z-index

| Name | Min-width |
|---|---|
| Mobile (base) | — (375px target) |
| Tablet | 768px |
| Desktop | 1024px |

Z-index tokens: `--z-base` 1, `--z-dropdown` 100, `--z-sticky` 200, `--z-sidebar` 300, `--z-overlay` 1000, `--z-modal` 1100, `--z-toast` 2000, `--z-tooltip` 3000.

Motion: `--duration-fast` 150ms (hover/focus/press), `--duration-base` 200ms (mount), `--duration-slow` 300ms (sheets/overlays), easing `--ease-standard: cubic-bezier(0.22, 1, 0.36, 1)`. Motion confirms, never decorates.

---

## 3. Layout

### 3.1 App shell

```
.app-layout              — flex row, background: --background-default
  .sidebar               — 16rem (≥768px), hidden <768px; Nav Items (§4.9)
  .main-content
    .top-app-bar         — mobile-only
    .page-header
    [page content]
```

Safe areas: `padding-bottom: max(var(--spacing-lg), env(safe-area-inset-bottom));`

### 3.2 Page header

```jsx
<header className="ds-page-header">
  <div className="ds-page-header__heading">
    <Users size={24} strokeWidth={2} aria-hidden="true" />
    <h1 className="ds-page-header__title type-h1">Meus alunos</h1>
  </div>
  <div className="ds-page-header__actions">
    <button className="btn btn--secondary">Importar</button>
    <button className="btn btn--primary"><Plus size={16} strokeWidth={2} aria-hidden="true" />Convidar aluno</button>
  </div>
</header>
```

Biblioteca pages use `LibraryPageHeader` (`src/components/LibraryPageHeader.jsx`: `icon`, `title`, `actions`), which renders exactly this markup. The heading icon is 24px, the same as the sidebar icon.

- Title `type-h1`, `--text-primary`, sentence case.
- Actions right-aligned, `gap: var(--spacing-sm)`, primary rightmost. One primary per screen.
- No counters/subtitles strip in the header — counts go in Metric Cards (§4.10) or Segmented counts (§4.12).
- Mobile: actions wrap under the title; primary may go full-width.

### 3.3 Surfaces & separation

- Page bg `--background-default`. Section cards `--background-surface` + `--radius-xl`, padding `--spacing-xl` (mobile `--spacing-lg`). **No shadow. No border by default** — the surface/background contrast + whitespace separates them. Add `1px solid var(--border-default)` only when two surfaces of the same color touch.
- Inside a section card, internal boxes (KPI box, search, chart area) use `--background-surface-elevated` + `--radius-lg`.
- List items inside a section separate by whitespace (`gap: var(--spacing-sm)`) or a `--border-subtle` divider — pick one per list, not both.
- Gap between sections: `--spacing-xl` (mobile) / `--spacing-2xl` (desktop).

---

## 4. Componentes

Names match the Figma components. Each lists anatomy, tokens, and the CSS class to use/create in `src/index.css`.

### 4.1 ICON

Figma uses an `ICON` placeholder instance (magenta `#FF00FF`) to be swapped. **In code, icons are `lucide-react` only, `strokeWidth={2}`** (§5). Color via `--icon-*` tokens (`currentColor` inheriting from a class that sets `color: var(--icon-default)` etc.). Magenta never ships.

### 4.2 Button

Types × states (size MD):

| Type | Default | Hover | Pressed | Focus | Disabled |
|---|---|---|---|---|---|
| **Primary** `.btn--primary` | bg `--action-primary-default`, text `--text-inverse` | bg `--action-primary-hover` | bg `--action-primary-pressed` | default + `--focus-ring` | bg `--action-primary-disabled`, text `--text-disabled` |
| **Secondary** `.btn--secondary` (contorno) | bg `--background-surface`, 1px `--border-default`, text `--text-brand` | bg `--background-brand-subtle` | bg `--background-brand-subtle`, border `--action-primary-default` | + `--focus-ring` | bg `--action-primary-disabled`, text `--text-disabled`, no border |
| **Ghost** `.btn--ghost` | transparent, text `--text-brand` | bg `--background-brand-subtle` | bg `--background-brand-subtle` | + `--focus-ring` | text `--text-disabled` |
| **Conversion** `.btn--conversion` | bg `--action-secondary-default`, text `--text-on-secondary` | `--action-secondary-hover` | `--action-secondary-pressed` | + `--focus-ring` | bg `--action-secondary-disabled`, text `--text-disabled` |
| **Danger** `.btn--danger` (destructive confirm only) | bg `--feedback-error`, text `--text-inverse` | bg Red/400 via `--feedback-error-text` | same as hover | + `--focus-ring` | as primary disabled |

Usage: Primary = ação principal da tela (one per view). Secondary/Ghost = ações de apoio. **Conversion (laranja) = só CTA de WhatsApp.** Danger = only inside the confirm dialog.

Shape: `.btn` base → `border-radius: var(--radius-md)`, padding `var(--spacing-sm) var(--spacing-lg)`, `gap: var(--spacing-sm)`, Button/MD type (14/700), **sentence case, no letter-spacing, no uppercase**, min-height 40px desktop / 44px mobile. `.btn--lg` → Button/LG (16/700), min-height 48px, padding `var(--spacing-md) var(--spacing-xl)`. `.btn--block` → `width: 100%`. Icon 16px (MD) / 20px (LG).

Loading: disable + label "Carregando..." (keep width stable).

```jsx
<button className="btn btn--primary" disabled={saving}>{saving ? 'Carregando...' : 'Criar rotina'}</button>
```

Anti-patterns: two primaries side by side; orange for anything but WhatsApp; inventing new variants; uppercase labels.

### 4.3 IconButton

Compact action without text label. `.icon-button`: 40×40 (44×44 mobile), `--radius-md`, transparent bg, icon `--icon-default` 20px; hover bg `--background-surface-elevated`; focus `--focus-ring`. **Always `aria-label` + tooltip (`title` or Tooltip component).** Row menu trigger (`MoreVertical`) is an IconButton.

### 4.4 Badge

Indicador de status ou contagem. Two axes — **Tone × Style**:

| Tone | bg | text |
|---|---|---|
| Success | `--feedback-success-bg` | `--feedback-success-text` |
| Warning | `--feedback-warning-bg` | `--feedback-warning-text` |
| Error | `--feedback-error-bg` | `--feedback-error-text` |
| Brand | `--background-brand-subtle` | `--text-brand` |
| Neutral | `--badge-neutral-bg` (alias → Neutral/100) | `--text-secondary` |

| Style | Type | Use |
|---|---|---|
| **Status** `.badge--status` | OVERLINE (12/700 UPPERCASE) | State of an entity: ATIVO, INATIVO, PENDENTE, VENCIDO |
| **Tag** `.badge--tag` | Caption/Strong (12/700, sentence case) | Attributes/flags: "Sem plano", "Sem rotina ativa", "Hipertrofia" |

Shape: `--radius-full`, padding `var(--spacing-2xs) var(--spacing-sm)`, no border, no dot, no icon by default.

Classes: `.badge .badge--status .badge--success` / `.badge .badge--tag .badge--warning`. **Always the bg+text pair — never colored text alone, never a colored stripe/bar.** No per-page badge variants.

### 4.5 Avatar

Iniciais (first + last name initial, UPPERCASE) ou foto. `.avatar`: circle `--radius-full`, bg `--background-brand-subtle`, text `--text-brand`, Caption/Strong. Sizes: 32 (inline), 40 (row/list — default), 56 (profile header). Photo: `object-fit: cover`. No status ring — status is shown with a Badge next to the name.

### 4.6 Input

```jsx
<div className="field">
  <label className="field-label type-caption-strong" htmlFor="name">Nome</label>
  <input id="name" className={`input${error ? ' input--error' : ''}`} placeholder="Placeholder" />
  {error && <span className="field-error type-caption" role="alert">{error}</span>}
</div>
```

- Label above, Caption/Strong, `--text-primary`, gap `--spacing-xs`.
- Field: bg `--background-surface`, 1px `--border-default`, `--radius-md`, height 40px (44 mobile), padding `0 var(--spacing-md)`, Body/Default, text `--text-primary`, placeholder `--text-tertiary`.
- Hover border `--border-strong`; focus border `--border-focus` + `--focus-ring`; error border `--border-error` + message in `--feedback-error-text`; disabled bg `--background-surface-elevated`, text `--text-disabled`.
- Search variant `.input--search`: leading `Search` icon 16px `--icon-default`; may sit on `--background-surface-elevated` with no border inside a section card.
- Select and textarea share the same tokens (`.input` applied to `<select>`/`<textarea>`).
- Password: `PasswordField` (`src/components/PasswordField.jsx`: `id`, `label`, `value`, `onChange`, `error`, `hint`) — `.input` inside `.input-reveal` with a trailing show/hide IconButton (`Eye`/`EyeOff`, "Mostrar senha"/"Ocultar senha"). Don't hand-roll password toggles.
- Link inside a sentence (e.g. "Entrar" after an error message): `.text-link` (`--text-link`, 600, underline on hover, `--focus-ring`).

### 4.7 Toggle

Switch on/off for preferences, filters, settings. `.toggle`: track 36×20 `--radius-full`; off track `--toggle-track-off` (alias → Neutral/300); on track `--action-primary-default`; thumb `--background-surface`. Disabled: track `--action-primary-disabled`. Render as `<button role="switch" aria-checked>` with a visible label. Focus `--focus-ring`. Use `ds/Toggle` (`src/components/ds/Toggle.jsx`: `checked`, `onChange(next)`, `label` required, `describedBy`, `disabled`); don't hand-roll switches.

### 4.8 Segmented / Segmented Item

Grupo de controle segmentado para filtros ou modos de visualização. Segmented Item is internal — never used alone.

```jsx
<div className="segmented" role="tablist" aria-label="Filtrar alunos">
  {filters.map((f) => (
    <button key={f.id} role="tab" aria-selected={active === f.id}
      className={`segmented-item${active === f.id ? ' segmented-item--active' : ''}`}
      onClick={() => setActive(f.id)}>
      {f.label} <span className="segmented-item-count">({counts[f.id]})</span>
    </button>
  ))}
</div>
```

- Container: bg `--background-surface-elevated`, `--radius-md`, padding `--spacing-2xs`, inline-flex.
- Item: Body/Default, `--text-secondary`, `--radius-sm`, padding `var(--spacing-xs) var(--spacing-md)`; count in `--text-tertiary`.
- Active: bg `--background-surface`, text `--text-primary` Body/Default Strong. No shadow.
- Mobile: horizontal scroll if overflowing (no wrap).

### 4.9 Nav Item

Sidebar navigation. Two levels: **Main** (sections, icon 20px + Body/Default Strong) and **Sub** (sub-pages, indented, Body/Default, no icon).

- `.nav-item`: `--radius-md`, padding `var(--spacing-sm) var(--spacing-md)`, gap `--spacing-md`, text `--text-secondary`, icon `--icon-default`.
- Hover: bg `--background-surface-elevated`.
- Active: bg `--background-brand-subtle`, text `--text-brand`, icon `--icon-brand`. **No side bar/stripe.**

### 4.10 Metric Card

Card de métrica com rótulo, valor e apoio. Tones: **Neutral, Error, Warning, Brand**.

```jsx
<div className="metric-card metric-card--warning">
  <span className="metric-card-label type-body-strong">Sem rotina ativa</span>
  <span className="metric-card-value type-h2">3</span>
  <span className="metric-card-support type-caption">alunos precisam de rotina</span>
</div>
```

- bg `--background-surface-elevated`, `--radius-lg`, padding `--spacing-lg`, no border, no shadow. Inside a section card or on a page-level row.
- Label Body/Default Strong `--text-primary`; value H2 `--text-primary` + `tabular-nums`; support Caption `--text-secondary`.
- Tone recolors **only the value**: Error `--feedback-error-text`, Warning `--feedback-warning-text`, Brand `--text-brand`. Background never tinted.
- Row of metric cards: 2 columns mobile, up to 4 columns ≥768px. Max 4.

### 4.11 KPI

Isolated performance number used **inside** cards/sections (no own container).

- Label OVERLINE `--text-secondary`, value H2 (or H4 in dense rows) `--text-primary` + `tabular-nums`, support Caption `--text-secondary`.
- Stacked, gap `--spacing-2xs`. Align left (or right in table-like rows).

### 4.12 Linha de aluno (Student Row)

Row of the Meus Alunos table (`StudentsTable` + `StudentRow` in `src/components/students/`), built on `ListTable` (§4.19). Columns: **Aluno · Status · Aderência · Último treino · ⋮**.

1. **Aluno** (name cell): Avatar 40px (§4.5) as `lead`; name as the title button (opens the student); email Caption `--text-secondary` as subtitle; tag badges (Warning/Neutral Tag: "Sem plano", "Sem rotina ativa") as `nameExtra`.
2. **Status**: Status Badge (ATIVO/PENDENTE/VENCIDO).
3. **Aderência**: value `75%` (Body Strong, `kpi-value--*` tone) + support `3/4 treinos` (Caption).
4. **Último treino**: value `Há 2 dias` (Body Strong, tone by recency).
5. **⋮**: `RowMenu` (§4.15).

- Whole row clickable (navigates to the student); hover bg `--background-surface-elevated`, `--focus-ring` on the title button.
- Stacked layout (<1280px): avatar + name + menu on top, data cells below; Aderência/Último treino get their column name as a caption prefix (`data-label`) because headers are hidden. KPIs never get hidden — they're the reason the list exists.
- Missing values: adherence `–`, último treino `Nunca`. Never `Invalid Date`.
- Person name: `firstName + " " + lastName`, fallback email.

### 4.13 Accordion Header

Cabeçalho colapsável de seção de conteúdo; agrupa informações (e.g. treinos dentro de uma rotina).

- Left: index chip (`1`) — 24×24, `--radius-sm`, bg `--background-brand-subtle`, text `--text-brand` Caption/Strong; then Title Body/Large Strong `--text-primary` + Meta Caption `--text-secondary` below.
- Right: optional KPI pair (OVERLINE label + Body/Default Strong value), then chevron IconButton (`ChevronDown`, rotates 180° when open, `--duration-fast`).
- Whole header is the toggle `<button aria-expanded aria-controls>`. Padding `--spacing-lg`. Body content padding `0 var(--spacing-lg) var(--spacing-lg)`.

### 4.14 Date Block

Compact date for session/billing lists: OVERLINE weekday (`SEG`) / H3 day (`21`) / OVERLINE month (`SET`), centered, `--text-secondary` for overlines, `--text-primary` for day. Width 40px. Missing date → `-`.

### 4.15 Row menu (3-dot)

Row with **2+ actions** → `RowMenu` (`src/components/RowMenu.jsx`): props `ariaLabel` (required), `onEdit`, `onDelete`, `deleteLabel` (default "Excluir"), `deleteDisabled`/`deleteDisabledTitle`, `extraItems`, `triggerDisabled`. Trigger = IconButton `MoreVertical`. Menu = dropdown: bg `--background-surface`, `--radius-lg`, `--shadow-overlay`, items Body/Default, destructive item `--feedback-error-text` (`row-menu-item--danger`). One action only → direct button/IconButton. Don't reinvent per-page menus.

### 4.16 Confirm dialog

Never `window.confirm()`. Use `ds/ConfirmDialog` (`src/components/ds/ConfirmDialog.jsx`) driven by `useConfirmDialog` (`src/hooks/useConfirmDialog.js`):

```jsx
const { dialogProps, requestConfirm } = useConfirmDialog();

const handleDelete = (item) => requestConfirm({
  message: `Excluir "${item.name}"? Esta ação não pode ser desfeita.`,
  onConfirm: () => api.delete(`/endpoint/${item.id}`),
});

{dialogProps && <ConfirmDialog {...dialogProps} />}
```

The dialog stays open and busy (buttons disabled, `busyLabel`) while `onConfirm` runs, closes afterwards, and a rejection becomes an error toast. Optional `confirmLabel` (default "Excluir") and `busyLabel`; `confirmTone="primary"` for non-destructive confirms. Markup is `ds-overlay`/`ds-dialog` with `role="alertdialog"`; Escape/scrim cancel unless busy.

Optional `children` render between the message and the actions (`.ds-dialog__body`), for the one field a confirmation depends on (e.g. the template select of the ad hoc feedback). Role, class and accessible name (the message) stay the same. `useConfirmDialog` keeps the `onConfirm` of the moment the dialog opened, so a value picked inside the dialog is read through a ref.

### 4.16b Biblioteca patterns

- `LibraryListView` (`src/components/LibraryListView.jsx`): body of a Biblioteca list. Resolves loading → error → empty library (CTA) → toolbar + batch bar + list + footer, in that order; props `status`, `isEmptyLibrary`/`empty`, `toolbar`, `batch`, `footer`, `isNoResults`.
- `LibraryListView` also takes `nameLabel`, `columns` (`[{ key, label }]`) and `selectable`, forwarded to `LibraryList`, which renders a `ListTable` (§4.19) or the `EmptyBlock` when there are no rows / no results.
- `LibraryListRow` (`src/components/LibraryList.jsx`): thin wrapper over `ListTableRow` — `title`, `titleBadge`, `subtitle`, `cells` (`{ [columnKey]: node }`, badges stay `ds/Badge`, counts are plain text), `rowMenuProps` (→ `RowMenu`), `onOpen`, `ariaLabel`, `selectable`/`selected`/`onToggleSelect`/`selectAriaLabel`/`selectDisabled` for batch selection.
- `LibraryFooter`: "Mostrando X de Y" (`role="status"`) + ghost "Ver mais" while `shown < total`.
- `LibraryEditorLayout`: edit-page shell: ghost "Voltar" + `type-h1` title, then skeleton (`loading`), `EmptyBlock` for `notFound`/`error`, or the children (`ready`). "Not found" only after the request ends (CLAUDE.md RULE 9).

### 4.17 Modal / Bottom sheet

Mobile: sheet slides up from bottom (`--duration-slow`, `--ease-standard`), top corners `--radius-xl`. ≥768px: centered dialog `--radius-xl`, max-width 560px. bg `--background-surface`, `--shadow-overlay`, scrim `--background-overlay`. Header: title H3 + close IconButton (`X`, `aria-label="Fechar"`). Footer: actions right-aligned (mobile: full-width stacked, primary on top). Trap focus, close on Escape.

### 4.18 Tooltip & Dropdown

Tooltip: bg `--background-inverse`, text `--text-inverse` Caption, `--radius-md`, padding `var(--spacing-xs) var(--spacing-sm)`, `--shadow-overlay`, z `--z-tooltip`. Dropdown: see row menu (§4.15).

### 4.19 Tables

**List tables** (Biblioteca, Meus Alunos, Financeiro cobranças) use `ListTable` + `ListTableRow` (`src/components/ds/ListTable.jsx`). Never hand-roll a list table.

- Markup: `.table-card` > `table.table.library-table`. Header order: name column (`nameLabel`), data `columns` (`[{ key, label, hiddenLabel? }]`), "Ações" (visually hidden), "Selecionar" (visually hidden, only when `selectable`).
- Row props: `title`, `titleBadge`, `subtitle`, `lead` (e.g. Avatar), `nameExtra` (e.g. tag badges), `cells` (`{ [columnKey]: node }`; blank → "—"), `rowMenuProps`, `onOpen`, `ariaLabel`, selection props, `muted` (voided/inactive row), `busy` (`aria-busy` while mutating).
- Whole row opens via `onOpen`; clicks on the checkbox, menu or any button/link inside never open it. Checkbox is the last column.
- Header: Caption bold UPPERCASE with overline tracking, `--text-secondary`, divider `--border-default`; cells Body/Default `--text-primary`, padding `--spacing-md` `--spacing-lg`, dividers `--border-subtle`; hover `--background-surface-elevated`; counts/money `tabular-nums`.
- Card is `overflow: visible` (`.table-card--overflow-visible`) so the `RowMenu` dropdown of the last row is not clipped.
- Responsive is CSS only, same DOM (never duplicate cell content): real table from **1280px**; below, rows stack (name + menu + checkbox on top, data cells wrapping below, header row and "—" cells visually hidden). Never overflow at 375px.
- Other tables (admin, invites): `.table-col-desktop-only` / `.table-col-mobile-only` for progressive disclosure.

### 4.20 Empty, loading, toast

- **Empty state**: icon 32px `--icon-default` in a 64px `--radius-full` `--background-surface-elevated` circle; title H4; description Body/Default `--text-secondary`; one Primary button. Copy: "Sem [entidade] ainda" / "[Verbo] o primeiro [entidade]…".
- **Loading**: `.loading-screen` with "Carregando..." for whole-resource fetches; skeletons (`--background-surface-elevated` pulse, matching radius) for lists. Never show "não encontrado" before the GET completes.
- **Toast**: `useToast()` → `showToast(msg, 'success' | 'error')`. Visual uses the `feedback/*-bg` + `-text` pair. Never a custom toast element.

### 4.20b Banner

Inline message that explains a rule or a pending step where it applies. Use `ds/Banner` (`src/components/ds/Banner.jsx`: `tone`, `children`, `action`, `onDismiss`); never a hand-rolled coloured box.

| Tone | bg | text + icon | Role | Icon |
|---|---|---|---|---|
| `info` (default) | `--feedback-info-bg` | `--feedback-info-text` (icon `--feedback-info`) | `note` | `Info` |
| `warning` | `--feedback-warning-bg` | `--feedback-warning-text` | `note` | `TriangleAlert` |
| `error` | `--feedback-error-bg` | `--feedback-error-text` | `alert` | `CircleAlert` |
| `success` | `--feedback-success-bg` | `--feedback-success-text` | `status` | `CircleCheck` |

- Shape: `.ds-banner` — `--radius-lg`, padding `--spacing-md`, gap `--spacing-md`, icon 20px, text Body/Default. No border, no shadow, no side stripe.
- `action` (optional): one button, or a `.ds-banner__actions` group of at most two (`btn--secondary` + `btn--ghost`; never `btn--primary`, the page keeps its own primary).
- `onDismiss` (optional): renders a trailing IconButton (`X`, `aria-label`/`title` "Fechar aviso") and adds `.ds-banner--dismissible`; below 768px the `.ds-banner__actions` group drops to its own row under the text. The banner does not remember the dismissal — the caller decides how long it lasts (e.g. `sessionStorage` for the session).
- `success` confirms the step the banner asked for and then goes away; do not leave it on screen.

```jsx
<Banner tone="warning" onDismiss={handleDismiss} action={(
  <div className="ds-banner__actions">
    <button type="button" className="btn btn--secondary">Inserir código</button>
    <button type="button" className="btn btn--ghost">Reenviar</button>
  </div>
)}>
  <strong className="type-body-strong">Confirme seu e-mail</strong>
  <span>Use o código enviado para ana@exemplo.com.</span>
</Banner>
```

### 4.21 Charts

Only `--chart-*` tokens (sv-full / sv-cut / abandoned / track, plus fat and effort-1 to 5 for their own data). Never brand orange, never other hues. Labels Caption `--text-secondary`.

### 4.22 Student app previews (ScoreScale, StarRating, PhoneFrame)

Read-only presentation pieces that show the trainer what the student sees in the app. No state, no handlers; never use them as inputs.

- `ds/ScoreScale` (`src/components/ds/ScoreScale.jsx`: `min` = 0, `max` = 10, `minLabel`, `maxLabel`) → `.score-scale`: one cell per value (Caption/Strong, `tabular-nums`, 1px `--border-default`, `--radius-sm`, bg `--background-surface`) in a single row, and the meaning of each end below in Caption `--text-secondary` when given.
- `ds/StarRating` (`src/components/ds/StarRating.jsx`: `max` = 5, `label`) → `.star-rating`: `max` lucide `Star` icons 24px in `--icon-default`, `role="img"` named "`max` estrelas"; the icons are `aria-hidden`.
- `ds/PhoneFrame` (`src/components/ds/PhoneFrame.jsx`: `label` required, `children`) → `.phone-frame`: bezel `--background-surface-elevated` + 1px `--border-default`, `--radius-xl`; screen `--background-surface`, `--radius-lg`, padding `--spacing-lg`. `role="group"` named by `label`. No shadow.

### 4.23 PhotoFrame

Photo tile in a fixed 3:4 frame, so the layout does not move while the image loads. Use `ds/PhotoFrame` (`src/components/ds/PhotoFrame.jsx`: `src`, `alt` required, `caption`, `onOpen`, `onError`, `failed`, `emptyLabel`, `fit` = `cover` | `contain`); the round `Avatar` (§4.5) stays for people.

- `.photo-frame`: `<figure>` with the media and, when given, the caption (Caption, `--text-secondary`; `<strong>` inside it is `--text-primary` 700), gap `--spacing-xs`.
- `.photo-frame__media`: `aspect-ratio: 3 / 4`, `--radius-md`, bg `--background-default` while the image loads. Image `object-fit: cover` (`fit="contain"` → `.photo-frame--contain`, whole photo, for an enlarged view), `loading="lazy"`, `referrerPolicy="no-referrer"`.
- `onOpen` wraps the image in a button named "Ampliar foto: `alt`" (`cursor: zoom-in`, `--focus-ring`); without it the image is not interactive.
- No `src` → `emptyLabel` (Body/Default Strong, `--text-secondary`) inside a 1px dashed `--border-strong` frame. `failed` → `ImageOff` 20px + "Não foi possível carregar a foto" (Caption) instead of the image and the button. The caller decides when a load error (`onError`) becomes `failed`.
- No shadow, no hover transform.

### 4.24 Plan picker (PlanCard, PriceTag, FeatureList)

Pieces of a screen where someone compares and picks a plan (platform subscription). Presentation only: no state, no API.

- `ds/PriceTag` (`src/components/ds/PriceTag.jsx`: `amount` required, `period` required, `listAmount`, `note`) → `.price-tag`: amount in BRL (H2, `tabular-nums`) followed by the period ("por mês", Body/Default `--text-secondary`). `listAmount` higher than `amount` renders before it as `<del class="price-tag__old">` (`--text-tertiary`, line-through); equal or missing renders nothing. `note` → `.price-tag__note` (Caption, `--text-secondary`) under the price.
- `ds/FeatureList` (`src/components/ds/FeatureList.jsx`: `items` string[]) → `ul.feature-list`: one row per item with a decorative lucide `Check` 16px in `--feedback-success` (icon, never text colour) and the text in Body/Default. Renders nothing without items.
- `ds/PlanCard` (`src/components/ds/PlanCard.jsx`: `title`, `price` `{ amount, listAmount?, period, note? }`, `features`, `badge`, `action`, `actionNote`, `current`) → `article.plan-card` named by its `h3` title (H4): title + optional `badge` (a `ds/Badge`, Tag style), `PriceTag`, `FeatureList`, then the `action` the caller passes (a `.btn`).
  - `actionNote` (optional `{ title?, detail? }`) → `div.plan-card__action-note` right before the action: what pressing the button costs or does now. `title` → `p.plan-card__action-note-title` (H4, `--text-primary`, `tabular-nums`: "Hoje você paga R$ 59,92"); `detail` → `p.plan-card__action-note-detail` (Caption, `--text-secondary`: the reason, or the loading text). Each renders only when given. Plain text: no box, colour, Badge or Banner, and the monthly price stays the biggest number of the card; missing renders nothing.
  - Surface: `--background-surface-elevated`, `--radius-lg`, padding `--spacing-lg`, 1px transparent border. **No shadow, no hover transform.**
  - `current` → `.plan-card--current`: `--background-surface` + 1px `--action-primary-default` border (the plan in use). It is an outline of the whole card, not a status stripe; the state itself is still said in words (disabled "Seu plano" button).
  - One `btn--primary` in the whole grid (the recommended plan); the other cards use `btn--secondary`. Grid is the caller's: 1 column by default, 3 from 1024px (three plans on sale, so no empty cell).

```jsx
<PlanCard
  title="Platinum"
  price={{ amount: 59.9, listAmount: 99.9, period: 'por mês' }}
  features={['Até 100 alunos ativos', 'Financeiro e cobrança dos alunos']}
  badge={<Badge tone="brand" variant="tag">Recomendado</Badge>}
  action={<button type="button" className="btn btn--primary">Assinar Platinum</button>}
/>
```

---

## 5. Iconografia

- `lucide-react` only, `strokeWidth={2}`.
- Sizes: 16 (inline, buttons MD), 20 (nav, IconButton, buttons LG), 24 (page-level emphasis), 32 (empty state).
- Color via `--icon-default` / `--icon-brand` / `--icon-inverse` / `--icon-disabled` and `feedback/*` base tokens for status icons. **Never orange.**
- Decorative icons `aria-hidden="true"`; icon-only buttons need `aria-label`.
- No fitness clichés (dumbbells, flames, apples) as decoration.

---

## 6. Estados de interação

| Element | Hover | Focus-visible | Pressed | Disabled |
|---|---|---|---|---|
| `.btn--primary` | `--action-primary-hover` | `--focus-ring` | `--action-primary-pressed` | `--action-primary-disabled` + `--text-disabled` |
| `.btn--secondary` / `.btn--ghost` | `--background-brand-subtle` | `--focus-ring` | brand-subtle + primary border | `--text-disabled` |
| `.btn--conversion` | `--action-secondary-hover` | `--focus-ring` | `--action-secondary-pressed` | `--action-secondary-disabled` |
| `.input` | `--border-strong` | `--border-focus` + `--focus-ring` | — | surface-elevated bg + `--text-disabled` |
| clickable row/card | `--background-surface-elevated` | `--focus-ring` | — | — |
| `.icon-button`, `.nav-item` | `--background-surface-elevated` | `--focus-ring` | — | `--icon-disabled` |

Transitions: `background-color, border-color, color` over `var(--duration-fast) var(--ease-standard)`. No transform/scale/translate on hover. No shadow changes (cards never have shadow). Never `outline: none` without `--focus-ring`.

---

## 7. Voz & microcopy

TeuFit: amigável & companheiro (constância sem neura), técnico & preciso, direto. No emoji, no hype, never a shouting coach.

- Sentence case everywhere (titles, buttons, tabs). UPPERCASE only via OVERLINE style (KPI labels, status badges, date block, list-table headers).
- "Você", never "tu"/"vocês".
- Numbers lead: "3/4 treinos" > "Você fez 3 de 4 treinos".

| Correct | Never |
|---|---|
| Aluno | Cliente, paciente, usuário, atleta |
| Treino | Workout, training |
| Rotina | Protocolo (in UI copy) |
| Consultoria | Mentoria, coaching, pacote |
| Anamnese | Formulário de saúde, intake |
| Excluir | Deletar, remover, apagar |
| Salvar | Submeter, enviar (persistência) |
| Criar | Adicionar (como verbo de criação) |
| Carga | Peso (em treino) |
| Série / Rep / RPE / PR | Set / Repetição / Esforço percebido / Recorde pessoal |

**Exceção — área da nutricionista (`/nutritionist/*`)**: ali o termo é **"paciente"** (nunca "aluno" nem "cliente"): Meus pacientes, Convidar paciente, "Recado para o paciente". "Aluno" continua valendo em todo o resto do app (treinador). "Plano alimentar" e "refeição" substituem "rotina" e "treino" nessa área; "Prescrição" nomeia as etapas Metas → Cardápio → Orientações.

Templates: Confirm `Excluir [X]? Esta ação não pode ser desfeita.` · Empty `Sem [entidade] ainda` · Toast `[X] salvo.` · Loading `Carregando...`

---

## 8. Acessibilidade

- Contrast: text only with `text/*` or `feedback/*-text` tokens (AA). `feedback/*` base and orange are never text.
- `--focus-ring` visible on every interactive element.
- Icon-only buttons: `aria-label`. Toggle: `role="switch"` + `aria-checked`. Segmented: `role="tablist"`/`tab` + `aria-selected`. Accordion: `aria-expanded` + `aria-controls`.
- Form errors: `role="alert"`.
- Modals trap focus, close on Escape, return focus to trigger.
- Tab order = visual order; no positive `tabIndex`.
- Touch targets ≥ 44×44 on mobile.

---

## 9. Anti-padrões — NUNCA

- Hex, rgb, px literals or PRIMITIVE tokens (`--primitive-*`) in component CSS — semantic tokens only.
- Orange (`action/secondary`, Brand-Secondary) outside the WhatsApp conversion CTA.
- `box-shadow` on cards/containers. Shadow only `--shadow-overlay` on tooltip/dropdown/modal.
- Font-weight 300, 500, 800, 900.
- UPPERCASE buttons, tabs or titles; letter-spacing on buttons.
- Colored left/side bars, stripes, or rings to signal status — use Badge.
- Status shown as colored text without its `-bg` pair.
- `--radius-full` on cards, containers, buttons, inputs.
- Border + background + shadow stacked to separate things whitespace could separate.
- Transform/scale animations on hover.
- Inline `style={{}}` for fixed values; `!important`; magic z-index.
- `window.confirm`, `window.location.href` (internal), `fetch`, `error.response?.data?.message`.
- Multiple visible action buttons in a list row (use row menu).
- `Invalid Date` (use `-`), "não encontrado" before loading finishes.
- Per-page variants of shared components (`student-badge`, custom row menus, new button types).
- Magenta `#FF00FF` icon placeholder in code.

---

## 10. Checklist de review

**Tokens**
- [ ] Only semantic tokens (§2.3–2.7) in touched CSS; zero hex/px literals; zero `--primitive-*` outside `:root` alias definitions
- [ ] Spacing from `--spacing-*`, radius from `--radius-*` per usage table
- [ ] `npx vitest run src/designTokens.guard.test.js` passes

**Rules**
- [ ] Orange only on WhatsApp CTA
- [ ] No shadow on cards; overlays use `--shadow-overlay`
- [ ] Weights 400/600/700 only; type via `.type-*` scale
- [ ] Buttons sentence case
- [ ] Status = Badge with bg+text pair; no stripes
- [ ] `--radius-full` only on avatar/pill/badge/toggle
- [ ] Whitespace first; border/bg only when needed

**Components**
- [ ] Buttons use `.btn` + type modifier; one primary per view
- [ ] Badges: Tone × Style correct (Status uppercase / Tag sentence case)
- [ ] Lists (Biblioteca, students, charges) use `ListTable`; students follow the Linha de aluno columns (§4.12)
- [ ] Row with 2+ actions → `RowMenu`
- [ ] Charts only `--chart-*`

**Layout & a11y**
- [ ] Works at 375px with no horizontal overflow; `min-width` breakpoints only
- [ ] Touch targets ≥ 44px mobile
- [ ] `--focus-ring` on all interactive elements; aria labels/roles per §8
- [ ] Loading → content/empty order respected; no `Invalid Date`

**Code**
- [ ] No inline fixed styles; `npm run lint` clean; tests updated (`npm run test:run`)

---

## 11. UI next (behind the switch)

The new look is off by default. `UiVersionButton` ("Testar nova interface" / "Voltar à interface antiga") sets `data-ui="next"` on `<html>`; with classic the attribute does not exist. Until the switch is retired, sections 1 to 10 describe classic, and next changes only what is below.

**Rules**
- **Ground:** the page is white (`--background-default` → `--background-surface`). A page-level card has `1px solid var(--border-default)` and no shadow; a card inside an outlined card has no line.
- **Contrast tone:** a gray on white (hover, skeleton, photo placeholder) is `--action-support-default` or `--background-surface-elevated`, never `--background-default`.
- **Radius:** `--radius-md` is 10px (buttons, IconButton, inputs, nav items). Other radii are unchanged.
- **Support button** (`btn--secondary`, `btn--neutral`): bg `--action-support-default`, hover `--action-support-hover`, text `--text-primary`, no visible border; pressed adds a `--border-strong` line; disabled keeps the gray with `--text-disabled`. On a tinted surface (Banner) or directly on a light gray box (`--background-surface-elevated`) it is white. Floating over content (`.iarnold-fab`, `.scroll-pill__btn`) it is white with a `--border-strong` line.
- **Shell:** sidebar `--background-surface-elevated` without lines; active item white with `--text-brand` 600; hover `--action-support-hover`. Bottom nav white with a thin top line.
- **Blue** only on buttons, links, the active item and meters. **Orange** only on the WhatsApp CTA. Any other colour only when the user has to act.

**Shared patterns** (already styled under `/* next: shared */`; do not repeat them per screen)
- **Page header:** `.ds-page-header` as in classic; the leading icon is hidden and the title stands alone.
- **Tables:** no outer card, quiet header, thin row lines, text aligned with the page edge.
- **Toolbar:** no box; search and filters are gray without a line (`--action-support-default`). Segmented: gray track, chosen option white. Tabs: dark label, blue only in the underline.
- **Sentence case:** no uppercase label, table header or badge. A new uppercase class goes in the list of that block.
- **Numbers:** small secondary label above, large 700 value. An active or done status is plain secondary text; a badge is only for what needs action.
- **StrokeMeter** (`ds/StrokeMeter.jsx`): the only progress meter of next, slanted strokes, one per planned item. `value`, `total` (100 for a percentage), `max` (default 20), `size` `sm` for rows and `md` for summaries. Pass `label` when the number is not written beside it; without it the meter is decorative.

**Scoping CSS**
- Every rule goes in the "UI next" section at the end of `src/index.css`, and every selector starts with `:root[data-ui="next"]` (double quotes). Never edit a classic rule for next.
- Semantic tokens only. `--action-support-*` is used only in that section.
- The prefix adds (0,2,0) of specificity: check that modifiers (`--selected`, `:disabled`, `:hover`) still win, and restate them in the section when they do not.
- A new page-level card class goes in both lists of the section (outline, and nested without a line).
- The section is split by markers: `shared`, `painel`, `alunos`, `aluno`, `rotina`, `financeiro`, `iarnold`, `resto` (`/* next: <name> */`). A rule goes under its screen's marker; one that serves several screens goes in `shared`, and pages without a marker of their own in `resto`.
- `:hover` stands alone in its selector, never inside `:is()`. Never `:not(:focus-visible, .x)`: chain `:not(.x):not(:focus-visible)`.
- Behaviour, data and permissions stay the same in both looks. Prefer CSS. When the markup must differ, write a `...Next` component beside the classic one (`ControlTowerNext.jsx`) and choose it with `useUiVersion().isNext` at the smallest place; shared logic goes to a hook or `src/utils/`, never copied.
