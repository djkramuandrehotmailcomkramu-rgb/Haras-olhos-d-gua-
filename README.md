# Haras-olhos-d-gua-

## Pluviômetro (PWA)

App de coleta de chuva por talhão (`index.html`): painel, lançamento em teclado numérico, mapa, histórico, relatório (WhatsApp, PDF, CSV) e backup. Abra o site publicado no celular e use "Adicionar à Tela de Início". Funciona offline; os dados ficam no aparelho e são trocados entre aparelhos por backup.

## Controle de Safra (`controle-safra/`)

PWA de controle da colheita de soja da Fazenda Lagoa Formosa (pesagem, talhões e dashboard). Dados no Supabase (tabelas `cs_*`, RLS por perfil), com fila offline no aparelho. Abra `controle-safra/` publicado e use "Instalar aplicativo".

## Mapa de Colheita (`mapa-colheita/`)

PWA com o mapa dos talhões colorido por cultivar, baixa da colheita em sacas **por cultivar de cada talhão** e resumos por cultivar e da safra. Já vem cadastrado com a Lagoa Formosa 2026/27: os 18 contornos do KML, o plantio do "Mapa de plantio" (17 talhões, 26 cultivares, 2.228,35 ha) e a demarcação de cada cultivar dentro do talhão, extraída do desenho do PDF. Funciona offline; os dados lançados ficam no aparelho (IndexedDB) com backup em arquivo.

- **Instalar:** abra o endereço publicado; no Chrome (Android) toque em "Instalar app"; no iPhone, Safari → Compartilhar → "Adicionar à Tela de Início".
- **Atualizar:** publique os arquivos novos; o app pega a versão nova sozinho ao abrir com internet (ou Dados → "Atualizar o app"). Ao mudar o código, aumente `VERSION` em `sw.js`.
- **Outro mapa/planilha:** Dados → importar KML e planilha (Talhão, Cultivar, Hectares, Plantio). Dados → "Restaurar dados da Lagoa Formosa" volta ao cadastro original sem perder a colheita lançada.
- `tools/` tem os scripts que geraram os dados embutidos a partir do PDF e do KML (`exemplo/`, não publicado).
