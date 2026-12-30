# Area-C

Repositório de aplicações e utilitários da Área C do Serviço de Medicina Interna (ULS Santa Maria).

## Dashboard de actividades formativas e científicas

Aplicação web instalável (PWA) em [`actividades/`](actividades/), publicada em GitHub Pages:
`https://lspinhia.github.io/Area-C/`

Separadores: Início (com cartão de destaque, estado em directo, prontidão, faixa *O meu perfil* / *O meu sector* e atalho *Por preparar*), Calendário global (vistas **Semana**, **Mês** e **Ano**, arrastar-e-largar no modo de edição, bloqueios/congressos, filtro por sector/área, salto rápido de mês e exportação Markdown), Sessão Clínica da Área C, Sessão Externa
(patrocinada, com checklist COI de 3 itens), Sessão Mensal do Serviço, CAML, Visitas Clínicas (1-D, 2-A, 2-C), Arquivo Científico v2 (objectivos, mensagens-chave, referências DOI/PubMed, áreas temáticas e anexos), Estatísticas interactivas (comparação anual, cobertura curricular de Medicina Interna, transparência de patrocínios e **equidade da equipa**), Definições (em 4 abas: Aparência, O meu perfil e sector, Calendários `.ics` e Dados e ferramentas) e Acerca (`?` ao lado das Definições, também acessível no topo em telemóvel, em 3 abas: **Acerca**, **Manual** e **Evolução das versões**).
Inclui 3 temas (Claro, Intermédio — fundo escuro suave adaptado aos 6 esquemas com cartões claros — e Escuro, além do Automático) com selector rápido de ícone na barra superior, separador activo em **negrito e MAIÚSCULAS**, filtro rápido *Por preparar*, ordenação clicável nas tabelas, criação em série (semanal/quinzenal), pedido de tema por email (`mailto:`), horas formativas no Portefólio de Internato (PDF), Esquema v2 particionado por ano (`index.json`, `config.json`, `equipa.json`, `anos/YYYY.json`) com IDs estáveis de equipa e edição/estado activo de membros, alerta preventivo anti-dados de doentes (incl. URLs, fixos e email), submissão de propostas via Pull Request, Modo Ecrã / Sala de Reuniões (`#kiosk`, ecrã inteiro, Wake Lock e auto-actualização), pesquisa global insensível a acentos (`Ctrl+K` ou `/`), rotação inteligente 2.0 (pesos + bloqueios + Sessão Mensal), resumo semanal automático (GitHub Actions) e testes E2E Playwright.
Exporta calendários `.ics` globais, por tipo, por sector e por área temática (com lembrete de 30 min), além de ligações directas Google Calendar / Outlook Web e relatórios em CSV/PDF.
**Não contém dados de doentes nem registo de presenças.**

- **Manual do Utilizador (PDF, incl. Guia Rápido numa Só Página):** [Manual-Utilizador-Area-C.pdf](https://lspinhia.github.io/Area-C/Manual-Utilizador-Area-C.pdf)

### Instalar

- **Windows, macOS ou Linux:** abra o endereço no Chrome ou no Edge e clique em *Instalar* (botão no topo da página ou ícone na barra de endereço).
- **Android:** abra o endereço no Chrome, menu ⋮ → *Instalar aplicação* ou *Adicionar ao ecrã principal*.

Depois de aberta uma vez, a aplicação funciona sem rede.

### Numeração das versões

SemVer (`MAJOR.MINOR.PATCH`, por exemplo `2.3.0`): sobe o primeiro número em mudanças de arquitectura/esquema de dados, o do meio a cada funcionalidade e o último a cada correcção. O número está em `VERSAO_APP` (`actividades/js/app.js`) e tem de coincidir com `VERSAO` em `actividades/sw.js` e com os manifestos em `aplicacao/`; `DATA_VERSAO` é a data da versão e dela sai o ano do rodapé (`ferramentas/validar.mjs` verifica tudo). Sempre que `VERSAO_APP` muda em `main`, o fluxo *Gerar instaladores* compila e publica automaticamente a *release* `vX.Y.Z` (se ainda não existir).

### Versões para distribuir

- **HTML autónomo** (um só ficheiro, offline): `node ferramentas/gerar-autonomo.mjs dist`. O sítio publica também `Actividades-Formativas-e-Cientificas.html` e `Actividades-portatil.zip` (HTML + instruções), com ligações no rodapé.
- **Instalador `.bat` para Windows** (`Instalador-Windows.zip`, publicado no sítio e nas *releases*): extrair o ZIP e executar `Instalar.bat`; instala em `%LOCALAPPDATA%\Actividades Área C` e cria atalhos com o ícone no Ambiente de trabalho e no menu Iniciar, sem direitos de administrador. Código em `ferramentas/instalador-windows/`; gerado por `node ferramentas/gerar-instalador-windows.mjs <pasta>`.
- **Instaladores nativos** (Windows `.exe`, macOS `.dmg`, Linux `.AppImage`/`.deb`; `.exe` ~1 MB, `.dmg` ~7 MB, `.deb` ~2 MB; o `.AppImage` é maior, ~77 MB, porque leva as bibliotecas consigo; em vez de ~120 MB com Electron), em [`aplicacao/`](aplicacao/) (Tauri): gerados automaticamente ao actualizar `VERSAO_APP` em `main` (ou manualmente em GitHub → *Actions → Gerar instaladores → Run workflow*, podendo deixar a versão em branco para ler `VERSAO_APP`). Cria uma *release* com os instaladores e o ZIP. Não estão assinados digitalmente (ver `ferramentas/NOTAS-instalacao.md`). Localmente (com Rust e Node): `cd aplicacao && npm install && npm run instaladores`.

### Como editar os dados

Todos os dados estão em [`actividades/data/`](actividades/data/) no **Esquema v2 particionado por ano** (`index.json`, `config.json`, `equipa.json` e `anos/YYYY.json`), mantendo `actividades.json` sincronizado como espelho combinado.

**Opção A — no próprio dashboard (recomendada).**
1. Abra o endereço e use *Modo de edição* (Definições, a roda dentada ⚙ no fim dos separadores), ou abra `…/Area-C/?editar`.
2. Edite, crie ou elimine actividades (qualquer separador ou calendário). As alterações ficam guardadas no dispositivo.
3. No separador *Edição*: **Publicar alterações** (grava o JSON no repositório; requer um token do GitHub) ou **Exportar JSON** e carregue o ficheiro no repositório (*Add file → Upload files*, em `actividades/data/`).
4. A página pública actualiza-se 1 a 2 minutos após a publicação.

*Token:* GitHub → Settings → Developer settings → Fine-grained tokens → repositório `Area-C`, permissão *Contents: Read and write*. O token fica só na sessão do navegador (apaga-se ao fechar), a menos que marque «Lembrar»; não o partilhe.

**Opção B — editar o JSON no GitHub** e validar com `node ferramentas/validar.mjs`.

### Regras de geração (2027 em diante)

| Actividade | Regra |
|---|---|
| Sessão Clínica da Área C | Terças-feiras, 12:00–13:00; não ocorre na semana da sessão externa |
| Sessão Externa | 2.ª terça-feira do mês, 12:00; **data editável** (a sessão clínica troca automaticamente) |
| Sessão Mensal do Serviço | Última sexta-feira do mês, 12:00 |
| CAML | Manual (quintas-feiras, 12:00) |
| Visitas Clínicas | Manual; sem dia ou hora fixos; duração 1 hora |

Exclusões automáticas: feriados nacionais obrigatórios (incl. Páscoa e Corpo de Deus calculados), 13 de Junho (Santo António, feriado municipal de Lisboa) e períodos de pausa configuráveis. Carnaval e vésperas de Natal e Ano Novo geram apenas um alerta (tolerância de ponto habitual). Se uma sessão mensal cair em feriado, passa para a sexta-feira anterior; uma sessão externa passa para a terça-feira seguinte.

Gerar outro ano: separador *Edição → Gerar sessões periódicas*, ou `node ferramentas/gerar-ano.mjs 2028`.

### Publicação (GitHub Pages)

O fluxo `.github/workflows/pages.yml` valida os dados, gera os `.ics` e publica a pasta `actividades/`.
Em *Settings → Pages*, seleccione **Source: GitHub Actions**. Para uma página pública, o repositório deve ser público (ou a conta ter um plano que permita Pages públicas em repositórios privados).

### Desenvolvimento local

```
cd actividades && python3 -m http.server 8000   # http://localhost:8000
node ferramentas/validar.mjs
npm run testar
node ferramentas/gerar-ics.mjs
```
Sem dependências. O JavaScript são módulos ES nativos.
