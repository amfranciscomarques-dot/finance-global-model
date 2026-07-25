# Plano Unificado — finance-global-model / Versão Portuguesa

> Versão inglesa: [plan_EN.md](./plan_EN.md)
> 
> **Fontes fundidas:** `PLAN.md` (backlog diferido pós-auditoria, 2026-07-20) + plano de
> extensões internacionais (`plano-finance-global-model-internacional.md` /
> `plano-finance-global-model-international.md`, 2026-07-18). Ficheiro separado de
> `UNIFIED-PLAN.md` em 2026-07-21.
> 
> **Rev. 2026-07-20:** acrescentada a estratégia de alocação de tarefas entre modelos
> (K3 / K2.6) — ver §3, §5.x e §7.
> 
> **Rev. 2026-07-21:** **Fase 0 entregue** ✅ (288 testes verdes; detalhe em `CHANGELOG.md`).
> Estado marcado inline com ✅; secções de fases entregues mantidas como registo do plano.
> 
> **Rev. 2026-07-21 (2):** **Fase 1 entregue** ✅ (309 testes verdes; detalhe em
> `CHANGELOG.md`). O painel de conformidade passou a ter 11 verificações (`vat-reverse-charge`).
> 
> **Rev. 2026-07-21 (3):** **TD-04 entregue** ✅ — feed Frankfurter + ledger de caixa multi-moeda.
> 
> **Rev. 2026-07-21 (4):** **Fase 2 entregue** ✅ — motor de reconhecimento de receita IFRS 15 +
> documentação de preços de transferência. 336 testes verdes (309 + 27 novos).
> 
> Trabalho concluído → [`CHANGELOG.md`](./CHANGELOG.md) · dívida técnica assumida →
> [`TECH_DEBT.md`](./TECH_DEBT.md) · funcionalidades e design → [`README.md`](./README.md).

---

## 1. Ponto de situação

**Já entregue (não replanear):** consolidação IFRS 10 com eliminações IC, conversão cambial
IAS 21, imposto diferido IAS 12, IRC PT/ES/EUA via registo de providers, preços de
transferência, catálogo operacional bottom-up, painel de conformidade (11 verificações), motor de
IVA internacional (Fase 1 ✅). Todo o backlog de auditoria P1→P3 (2026-06-22) está fechado — ver `CHANGELOG.md`.

**Lacunas reais (❌ = inexistente, 🔶 = parcial):**

| Domínio                               | Estado | Onde hoje                                                              |
| ------------------------------------- | ------ | ---------------------------------------------------------------------- |
| IVA internacional                     | ✅      | `src/lib/tax/vat/` motor + verificação `vat-reverse-charge` (Fase 1 ✅) |
| Reconhecimento de receita IFRS 15     | ✅      | `src/lib/finance/revenue-recognition.ts` (Fase 2)                      |
| Conservação/eliminação RGPD           | ❌      | sem código de retenção                                                 |
| Aduanas / Incoterms / SH / exportação | ❌      | campos `hsCode`/`incoterm` semeados (Fase 0 ✅), sem lógica             |
| Trilho de auditoria                   | ✅      | log `AuditEvent` append-only com ator ligado às mutações (Fase 0)      |
| Segregação de funções                 | 🔶     | 3 papéis × gate no middleware; sem matriz de conflitos                 |

**Veículo de demonstração:** pack ficcional Meridian Group
(`src/lib/company-packs/template.ts`) — MERID (PT, mãe), MSUB (PT), MESP (ES), MUSA (EUA/USD).

## 2. Restrições rígidas (não quebrar)

- 309 testes vitest de valores de referência reconciliam o pack demo ao cêntimo — sempre verdes.
- `npm test` + `npx eslint .` + `npm run build` verdes após cada fase/estágio.
- Alterações ao schema **aditivas** (defaults/nuláveis) — dados semeados e golden values mantêm-se.
- Após cada fase: atualizar `plan_PT.md` / `CHANGELOG.md` / `TECH_DEBT.md` (convenção do repositório).

## 3. Visão unificada de prioridades

Dois estágios: **A — backlog de manutenção** (curto prazo, itens pequenos e independentes) e
**B — programa de extensões internacionais** (Fases 0–4, o corpo principal do trabalho).
Dentro de B, a ordem das fases é a prioridade. Itens sem dependência vêm primeiro.
A coluna **Modelo** indica a divisão K3/K2.6 recomendada (detalhe em §7).

| Prioridade | Item                                                                       | Estágio | Esforço   | Modelo (K3:K2.6) | Trigger / dependência                                   | Detalhe                       |
| ---------- | -------------------------------------------------------------------------- | ------- | --------- | ---------------- | ------------------------------------------------------- | ----------------------------- |
| ✅ Feita    | LOW.4 — validação de input nas rotas                                       | A       | Easy      | 0:100            | Nenhum — entregue 2026-07-21                            | [TD-01](./TECH_DEBT.md#td-01) |
| ✅ Feita    | LOW.3 — drift de arredondamento de juros                                   | A       | Trivial   | 0:100            | Entregue 2026-07-21 (trigger ainda não ativo)           | [TD-03](./TECH_DEBT.md#td-03) |
| ✅ Feita    | Fase 0 — Fundações (AuditEvent, RuleSet, campos) — **entregue 2026-07-21** | B       | 2–3 dias  | 10:90            | Ver `CHANGELOG.md`                                      | §5.1                          |
| ✅ Feita    | BACKLOG-COGS-MARGIN — âncora de forecast sem eliminação IC                 | A       | Medium    | 0:100            | Entregue 2026-07-21 (milestone forecast multi-entidade) | [TD-02](./TECH_DEBT.md#td-02) |
| ✅ Feita    | Fase 1 — Motor de IVA internacional — **entregue 2026-07-21**              | B       | ~1 semana | 40:60            | Fase 0                                                  | §5.2                          |
| ✅ Feita    | Fase 2 — IFRS 15 + documentação TP — **entregue 2026-07-21**               | B       | ~1 semana | 30:70            | Fase 0                                                  | §5.3                          |
| **P3**     | Fase 3 — RGPD retenção + matriz SdF                                        | B       | ~1 semana | 25:75            | Fase 0 (ator ligado)                                    | §5.4                          |
| **P3**     | Fase 4 — Aduanas, Incoterms, exportação                                    | B       | ~1 semana | 10:90            | Fases 0 + 1                                             | §5.5                          |
| ✅ Feita    | FX polish                                                                  | A       | Medium    | 0:100            | Feed Frankfurter + ledger de caixa multi-moeda          | [TD-04](./TECH_DEBT.md#td-04) |
| Diferido   | Multi-tenancy                                                              | A       | Large     | 0:100            | App serve mais de um grupo                              | [TD-05](./TECH_DEBT.md#td-05) |

**Sequência recomendada:** P0 (LOW.4) → ~~Fase 0~~ ✅ → ~~Fase 1~~ ✅ → ~~Fase 2~~ ✅ → Fase 3 → Fase 4, com os
restantes itens de A intercalados quando o seu trigger disparar. Máx. 2 frentes ativas.

## 4. Estágio A — Backlog de manutenção

Nenhum item bloqueia a demo atual (single-tenant, single-snapshot, tudo em EUR). Detalhe
completo em `TECH_DEBT.md`. **Todo o Estágio A é trabalho K2.6** — correções localizadas
com padrões claros, sem raciocínio jurídico nem prova matemática.

1. **LOW.4 — validação de input nas rotas (TD-01).** ✅ Entregue 2026-07-21. Passagem defensiva de validação nas
   rotas da API. Único item sem dependência upstream — compensa no momento em que algo além
   da demo fizer POST à API.
2. **BACKLOG-COGS-MARGIN (TD-02).** ✅ Entregue 2026-07-21. O forecast ancora
   em `computeConsolidation`, de modo que a base de receita inicial elimina IC e converte
   FX antes da margem do catálogo projetar COGS.
3. **LOW.3 — drift de arredondamento de juros (TD-03).** ✅ Entregue 2026-07-21. Trivial; só relevante se o
   horizonte de projeção passar os 5 anos.
4. **FX polish (TD-04).** ✅ Entregue 2026-07-21. Feed Frankfurter,
   linhas de ledger de caixa multi-moeda, e entidade demo `MMULT`. CTA recycling em
   disposals permanece diferido até disposals serem modelados.
5. **Multi-tenancy (TD-05).** Diferido até a app servir mais de um grupo.
6. **Simplificações do motor de IVA (TD-06).** VIES real, OSS/distance-selling,
   verificação TEDB ES/FR, RuleSet `'vat'` semeado — diferido até o primeiro pack real ou filing.

## 5. Estágio B — Programa de extensões internacionais

### Princípios de desenho (aplicam-se a todas as fases)

1. **Política como dados, não código** — taxas, prazos, códigos SH e conflitos SdF vivem em
   tabelas de regras versionadas (`RuleSet`) interpretadas por um motor "burro".
2. **Cada regra tem proveniência + confiança** (`verified | assumption | to-verify`).
3. **Factos à granularidade mais baixa**; atributos fiscais/aduaneiros na linha da transação.
4. **Eixo temporal deliberado** — cada módulo declara a data que o comanda.
5. **Estado = log de eventos append-only** — acrescentar, nunca mutar.
6. **Fases pequenas, tudo atrás de flags, máx. 2 frentes ativas.**
7. **Revisão adversarial** de toda a lógica fiscal/IFRS ("assumir que está errado").
8. **Decompor todos os números de destaque** por entidade/jurisdição.
9. **Documento-fonte único** — atualizar PLAN/CHANGELOG/TECH_DEBT após cada fase.
10. **Cada fase entrega um artefacto citável e validado** (motor + testes + cenário E2E).

### Convenções de arquitetura

- Módulo de domínio puro em `src/lib/<domínio>/`, a espelhar `src/lib/tax/`
  (provider/registry + fallback "unmodelled").
- Dinheiro: `round2` half-up (`src/lib/finance/money.ts`).
- Verificações de conformidade no formato de `src/app/api/compliance/route.ts`
  (score = % aprovação; `≥95 pass / ≥80 warning / <80 fail`).
- Seed: estender `PackEntity`/`PackICTransaction` em `types.ts` → `template.ts` → `seed.ts`.
- Testes: `*.test.ts` colocados (vitest, `db/test.db`), asserções de valores exatos.

### 5.1 Fase 0 — Fundações (≈2–3 dias) · P1 · K3:K2.6 = 10:90 — ✅ ENTREGUE 2026-07-21

Infraestrutura partilhada pelos quatro módulos. Entrega sozinha, gates verdes.

> **Estado real (registo):** entregue conforme planeado, com duas notas — a migração foi
> aplicada manualmente (`prisma db execute` + `migrate resolve`) porque a DB de dev tinha
> drift de `db push` (3 migrações antigas baselined, sem reset destrutivo); a entidade UE
> sem `vatNumber` de propósito é a **MESP (ES)**. 288 testes verdes (277 + 11 novos).
> Detalhe completo em `CHANGELOG.md`. A DB de dev precisa de re-seed
> (`POST /api/packs {"packId":"template","reset":true}`) para popular os campos novos.

- **Schema (uma migração aditiva):** `Entity + vatNumber?, defaultIncoterm?`;
  `IntercompanyTransaction + incoterm?`; `Product + hsCode?, countryOfOrigin?`;
  novo `AuditEvent` (append-only: actor, actionType, entityCodes, details);
  novo `RuleSet` (domain, version, rows JSON, isActive — política versionada genérica).
- **Código:** `src/lib/audit/log.ts` (`appendAuditEvent` + refatorar `api/audit/route.ts`
  para ler eventos reais com fallback sintetizado); ligar `actor` da sessão às rotas de
  mutação; `src/lib/rules.ts` (`loadRuleSet` com fallback em código); estender seed.
- **Template pack:** `vatNumber` nas 4 entidades (deixar uma UE **sem** número de propósito,
  para a verificação de conformidade ter um caso falhado real); `hsCode` + origem PT nos
  7 produtos do catálogo.
- **Testes/gates:** `audit/log.test.ts`; migração limpa; 288 testes intactos e verdes. ✅
- **Alocação de modelos:** K2.6 executa ~90% (schema, AuditEvent, RuleSet, seed, testes
  básicos — trabalho de "encanamento" de baixo risco lógico). K3 revê apenas o desenho da
  estrutura JSON genérica do `RuleSet`, que condiciona todas as fases seguintes.

### 5.2 Fase 1 — Motor de IVA internacional (≈1 semana) · P2 · K3:K2.6 = 40:60 — ✅ ENTREGUE 2026-07-21

> **Estado real (registo):** entregue conforme planeado, com duas notas — a API foi
> implementada como sub-rota dedicada `GET/POST/PUT /api/tax/vat` (mais limpo do que
> sobrecarregar o contrato `POST /api/tax` do IRC), e o RuleSet `'vat'` ainda não foi
> semeado: o motor corre sobre as linhas de fallback em código via `loadRuleSet`. A
> verificação `vat-reverse-charge` (11.ª) falha por design na MESP (67 → fail). 309 testes
> verdes (293 + 16 novos). Detalhe completo em `CHANGELOG.md`; matriz legal em
> `docs/study-notes/vat-eu.md`.

- **Estudo:** Diretiva IVA 2006/112/CE (art. 138 isenção intracomunitária; art. 146
  exportação; art. 196 reverse charge **serviços** — bens = art. 138 + aquisição
  intracomunitária no destino); CIVA arts. 6.º/14.º; reverse charge interno art. 2.º n.º 1
  e RITI (DL 290/92) — artigos exatos `to-verify`. Litmus: derivar os lançamentos dos
  4 regimes sem ajuda.
- **Implementação:** `src/lib/tax/vat/{types,rules,engine}.ts` — `resolveVatRegime`,
  `determineVat`, `validateVatFormat` (VIES real fora de escopo, stub atrás de interface).
  Taxas como dados: PT 23 % ✓, DE 19 % ✓; ES 21 % / FR 20 % `to-verify` contra EC TEDB.
  API: estender `src/app/api/tax/route.ts`. Verificação de conformidade `vat-reverse-charge`.
- **Testes:** 7 cenários (PT→PT 23 %; PT→ES c/ IVA 0 % RC; PT→ES s/ IVA 23 %; PT→EUA
  exportação 0 %; ES→DE RC; par desconhecido → `unmodelled`; adversarial: IVA revogado a
  meio inverte regime).
- **Entregáveis:** motor + testes · rota · verificação · notas `docs/study-notes/vat-eu.md`.
- **Alocação de modelos:** **K3** escreve o kernel do motor (`resolveVatRegime`,
  `determineVat`) — raciocínio jurídico cruzado Diretiva/CIVA/RITI, onde um artigo errado
  custa mais que os tokens poupados — e faz a revisão adversarial dos 7 cenários.
  **K2.6** expande: rota API, validação de formatos de IVA por país, e multiplica os testes
  a partir dos cenários canónicos escritos por K3.

### 5.3 Fase 2 — IFRS 15 + documentação TP (≈1 semana) · P2 · K3:K2.6 = 30:70 — ✅ ENTREGUE 2026-07-21

> **Estado real (registo):** entregue conforme planeado. O motor de reconhecimento de
> receita é um conjunto de funções puras (`allocateTransactionPrice`, `recognizeRevenue`,
> `recognizeContractRevenue`) com fecho ao cêntimo verificado por 13 testes. Contraprestação
> variável é restrita no início e ajustada quando valores reais são fornecidos. Alocação
> SSP coloca o cêntimo residual na maior obrigação; reconhecimento linear coloca o
> residual mensal no último mês. O pack template Meridian agora carrega uma
> `transferPricingPolicy` (`MSUB>MERID` 30 % cost-plus, tagged `to-verify`), persistida
> na tabela `Setting` no seed. Os builders de documentação TP produzem JSON master-file e
> local-file. 336 testes verdes (309 + 27 novos). Detalhe completo em `CHANGELOG.md`;
> notas de design em `docs/study-notes/ifrs15-tp.md`.

- **Estudo:** modelo de 5 passos IFRS 15 (contratos de fornecimento 12 meses, FOB ponto no
  tempo, rebates = contraprestação variável + restrição); OECD TP cap. V; art. 63.º CIRC.
  Litmus: alocar um contrato de 3 obrigações por SSP e esboçar o mapa no papel.
- **Implementação:** `src/lib/finance/revenue-recognition.ts` (puro) — `PerformanceObligation`,
  `RevenueContract`, `RecognitionEvent` (imutável, persiste via `AuditEvent` da Fase 0);
  `allocateTransactionPrice` (SSP proporcional, `round2`), `recognizeRevenue`,
  `applyVariableConsideration` (true-ups). `src/lib/finance/tp-documentation.ts` —
  master/local file JSON; política TP no template pack (MSUB→MERID 30 % cost-plus,
  ilustrativa, `to-verify`).
- **Testes:** 12 meses → 1/12 exato e Σ = preço ao cêntimo; FOB → 100 % no mês de entrega;
  rebate → estimativa restringida + true-up; arredondamento SSP → cêntimo residual na maior
  obrigação (regra documentada).
- **Entregáveis:** 2 módulos + testes · política TP no pack · notas `docs/study-notes/ifrs15-tp.md`.
- **Alocação de modelos:** **K3** no kernel — alocação SSP + restrição de contraprestação
  variável, com prova de que o arredondamento half-up fecha ao cêntimo (edge cases incluídos).
  **K2.6** em `tp-documentation.ts` (JSON master/local file), política no pack e na
  multiplicação dos testes mensais a partir dos canónicos.

### 5.4 Fase 3 — RGPD retenção + matriz SdF (≈1 semana) · P3 · K3:K2.6 = 25:75

- **Estudo:** RGPD arts. 5(1)(e), 17, 30, 44–49; SAP ILM e GRC SoD. Litmus: para cada
  categoria de dados, indicar início do relógio de conservação e base legal.
- **Implementação:** `src/lib/compliance/data-retention.ts` (RuleSet `domain: 'retention'`)
  — políticas default: PT docs 10 anos ✓ (art. 123.º n.º 4 CIRC; transporte 2 anos);
  ES 6 anos ✓ (Cód. Comercio art. 30); DE livros 10 anos ✓ mas **faturas 8 anos desde
  01.01.2025 (BEG IV)**; PII PT 4 / ES 5 / DE 3 anos — *guidance only*, tagged `assumption`.
  `checkRetentionCompliance`, `anonymizeRecord` (manual em v1).
  `src/lib/compliance/sod-matrix.ts` (RuleSet `domain: 'sod'`) — matriz semeada como dados
  (HIGH: gerir fornecedor × aprovar pagamento; importar TB × aprovar consolidação.
  MEDIUM: editar entidade × consolidar; gerir FX × consolidar). `detectSoDConflicts` usa o
  ator da Fase 0. Mapa `FUNCTION_ROLE` em `src/lib/auth/policy.ts`.
- **Verificações:** `data-retention`, `sod-conflicts` (100 − 25/HIGH − 10/MEDIUM, piso 0).
- **Entregáveis:** 2 módulos + testes · 2 verificações · mapa FUNCTION_ROLE · notas
  `docs/study-notes/gdpr-sod.md`.
- **Alocação de modelos:** **K3** modela a matriz de conflitos SdF e o
  `detectSoDConflicts` — problema de satisfação de restrições ("a mesma pessoa preparou e
  aprovou"). **K2.6** semeia as políticas de retenção no RuleSet, escreve os checks e o
  `anonymizeRecord`.

### 5.5 Fase 4 — Aduanas, Incoterms & exportação (≈1 semana) · P3 · K3:K2.6 = 10:90

- **Estudo:** Incoterms® 2020 (EXW/FCA/CIF/DDP); SAD/DAU; EUR.1 vs Form A; VIES, ECS/ICS2;
  CAU (Reg. 952/2013); TARIC. Litmus: preencher um esqueleto de SAD para uma remessa PT→EUA.
- **Implementação:** `src/lib/operations/customs.ts` — `buildExportDeclaration`
  (intra-UE → sem SAD, flag VIES; extra-UE → SAD com HS de `Product.hsCode`, Incoterm =
  default da entidade senão FCA (UE) / CIF (extra-UE)); **screening de partes bloqueadas**
  via RuleSet `domain: 'customs'` — hit bloqueia + escreve `AuditEvent`. Pass-through
  `incoterm?` em `ICSaleFlow` — **zero alteração à matemática de eliminações**.
  HS defaults (6 dígitos ✓ verificados; confirmar 8 dígitos CN/TARIC antes de uso real):
  grés 6912.00, porcelana 6911.10, cutelaria 8211/8215, vidro 7013.
- **Verificação:** `customs-documentation` (% produtos c/ hsCode + defaultIncoterm em
  entidades com vendas extra-UE).
- **Testes:** PT→EUA → SAD, 6912.00, CIF, sem origem preferencial; PT→ES → sem SAD;
  PT→PT → doméstico; parte bloqueada → recusado + auditoria; HS desconhecido →
  `unclassified`, nunca adivinhado.
- **Entregáveis:** módulo + testes · dados HS/Incoterm no pack · verificação · notas
  `docs/study-notes/customs-incoterms.md`.
- **Alocação de modelos:** **K2.6 ~95%** — mapeamento direto HS→SAD, Incoterms default,
  estruturas de documentos (regras if-then com dados de lookup). **K3** revê apenas a lógica
  de blocked-party screening (sensível a segurança/conformidade).

## 6. Sequenciamento e gates

```
Estágio A (P0: LOW.4 → LOW.3) ──► Fase 0 ✅ ──► Fase 1 (IVA) ✅ ──► Fase 3 (RGPD/SdF) ─┐
                                             ──► Fase 2 (IFRS 15) ─► Fase 4 (aduanas) ◄┘
COGS-MARGIN com o milestone multi-entidade · FX polish e multi-tenancy só por trigger
```

- Após **cada** fase: `npm test` (309 + novos) verde · `npx eslint .` 0 erros ·
  `npm run build` limpo · golden values inalterados · docs do repositório atualizados.

## 7. Estratégia de alocação entre modelos (K3 / K2.6)

**Objetivo:** maximizar qualidade e minimizar custo em tokens, usando cada modelo onde brilha.

### Regras de ouro

- **K3 (raciocínio profundo, custo alto):** só quando a **precisão lógica absoluta** ou o
  **raciocínio jurídico multi-nível** é crítico, e o erro custa mais em retrabalho do que
  os tokens gastos. Kernels fiscais, provas de arredondamento, revisão adversarial.
- **K2.6 (velocidade, custo baixo, contexto longo):** tudo o que é **padrão arquitetural,
  repetitivo ou de baixo risco lógico** — fundações, rotas API, seed, testes em padrão,
  documentação, mapeamentos diretos.

### Heurísticas de decisão rápida

| Situação                                                | Modelo | Porquê                                                                      |
| ------------------------------------------------------- | ------ | --------------------------------------------------------------------------- |
| "Se isto estiver errado, os 288 testes quebram"         | K3     | Custo do erro > custo dos tokens                                            |
| "Requer citação de artigos de lei e inferência cruzada" | K3     | K2.6 pode "alucinar" artigos (o plano já corrigiu um "CIVA art. 27" errado) |
| "É um if-then com dados de lookup"                      | K2.6   | Regra de mapeamento direto                                                  |
| "Preciso de prova matemática de arredondamento"         | K3     | K2.6 pode não detetar edge cases de half-up                                 |
| "Escrever N testes que seguem o mesmo padrão"           | K2.6   | Repetitivo, padrão claro                                                    |
| "Rever conflitos lógicos entre fases"                   | K3     | Contexto longo + raciocínio profundo                                        |
| "Documentar o que foi feito"                            | K2.6   | Síntese de código → texto                                                   |

### Padrão de interação (economia máxima)

1. **K3 gera o "kernel"** (motor de regras, função core) → ~10–15K tokens
2. **K2.6 expande** (testes, API, docs, seed) a partir do kernel → ~5–8K tokens
3. **K3 valida** (revisão adversarial curta) → ~3–5K tokens
4. **K2.6 aplica correções** → ~2–3K tokens

**Padrão de testes canónicos:** K3 escreve 3 testes "canónicos" + explica o padrão;
K2.6 multiplica. **Não** pedir a K3 para escrever dezenas de testes repetitivos.

### Resumo de custos estimados

| Modelo | Tokens estimados | Uso                                                                         |
| ------ | ---------------- | --------------------------------------------------------------------------- |
| K3     | ~25–35K          | Kernels fiscais, revisão adversarial (~5–8K/fase), lógica de arredondamento |
| K2.6   | ~60–80K          | Fundações, testes, docs, API, aduanas, manutenção (Estágio A)               |

**Razão K3:K2.6:** ~1:2,5 em tokens, mas ~1:1 em valor entregue — K3 evita retrabalho
jurídico. **Risco de economia falsa:** usar K2.6 no motor de IVA pode gerar artigos ou
regimes cruzados errados; o custo de debug + correção + re-teste dos 288 testes supera em
muito os tokens "poupados".

## 8. Registo de riscos (top)

| #   | Trigger                        | Falha prevista                                   | Contramedida                                                        |
| --- | ------------------------------ | ------------------------------------------------ | ------------------------------------------------------------------- |
| ★★★ | Novo módulo fiscal arranca     | Sobre-arquitetar o motor "ideal" durante semanas | Regra dos 30 min: artefacto executável para UMA jurisdição primeiro |
| ★★★ | Codificar taxas/regras         | Regras como ifs; taxa errada vinda de um blog    | RuleSet com `legalBasis` + `confidence`; revisão adversarial        |
| ★★☆ | Múltiplos campos de data       | Um timestamp serve IVA, receita e retenção       | Cada módulo declara a sua data condutora                            |
| ★★☆ | Reconhecimento com estado      | Saldos mutados, histórico perdido                | Eventos append-only; estado derivado por replay                     |
| ★☆☆ | Dashboard de conformidade demo | Tudo sempre a passar → demo parece falsa         | Um caso falhado deliberado semeado na Fase 0                        |

## 9. Resumo de entregáveis

| Fase | Ficheiros novos                                                 | Verificações                      | Testes                                                    | Schema                                                                        |
| ---- | --------------------------------------------------------------- | --------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 0 ✅  | `audit/log.ts`, `rules.ts`                                      | —                                 | `log.test.ts`                                             | `vatNumber`, `incoterm`, `hsCode`, `countryOfOrigin`, `AuditEvent`, `RuleSet` |
| 1 ✅  | `tax/vat/{types,rules,engine}.ts`, `api/tax/vat/route.ts`       | `vat-reverse-charge`              | `engine.test.ts` (16)                                     | —                                                                             |
| 2 ✅  | `finance/revenue-recognition.ts`, `finance/tp-documentation.ts` | —                                 | `revenue-recognition.test.ts`, `tp-documentation.test.ts` | `transferPricingPolicy` in `CompanyPack`                                      |
| 3    | `compliance/data-retention.ts`, `compliance/sod-matrix.ts`      | `data-retention`, `sod-conflicts` | 2 ficheiros de teste                                      | —                                                                             |
| 4    | `operations/customs.ts`                                         | `customs-documentation`           | `customs.test.ts`                                         | —                                                                             |

## 10. Estado de verificação legal (resumo do §13 do plano original)

Verificado contra fontes primárias/oficiais em 2026-07-17. **Correções importantes:**
a citação "CIVA art. 27.º = reverse charge" estava errada (correto: art. 2.º n.º 1 CIVA +
RITI DL 290/92); o art. 196 da Diretiva cobre **serviços**, não bens; retenção DE de
faturas passou a **8 anos desde 01.01.2025**. **Por verificar à data de implementação:**
taxas ES/FR (confirmar EC TEDB), artigos exatos do RITI, gama arts. 262–271 (declaração
recapitulativa), subpartidas CN/TARIC de 8 dígitos, prazos PII (guidance only). A coluna
`confidence` do RuleSet existe exatamente para isto.
