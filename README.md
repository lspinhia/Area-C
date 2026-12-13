# Area-C

Repositório de aplicações e utilitários da Área C do Serviço de Medicina Interna (ULS Santa Maria).

## Dashboard de actividades formativas e científicas

Aplicação web instalável (PWA) em [`actividades/`](actividades/), publicada em GitHub Pages:
`https://lspinhia.github.io/Area-C/`

Separadores: Início, Calendário global (semana e mês), Sessão Clínica da Área C, Sessão Externa
(patrocinada), Sessão Mensal do Serviço, CAML, Visitas Clínicas (1-D, 2-A, 2-C) e Estatísticas.
Exporta calendários `.ics` (subscrevíveis no Outlook, Google Calendar e Android) e relatórios em CSV/PDF.
**Não contém dados de doentes nem registo de presenças.**

### Instalar

- **Windows, macOS ou Linux:** abra o endereço no Chrome ou no Edge e clique em *Instalar* (botão no topo da página ou ícone na barra de endereço).
- **Android:** abra o endereço no Chrome, menu ⋮ → *Instalar aplicação* ou *Adicionar ao ecrã principal*.

Depois de aberta uma vez, a aplicação funciona sem rede.

### Numeração das versões

`1.<funcionalidade>.<correcção>` (por exemplo 1.28.0): sobe o número do meio a cada funcionalidade ou alteração e o último a cada correcção pequena. O número está em `VERSAO_APP` (`actividades/js/app.js`) e tem de ser igual a `VERSAO` em `actividades/sw.js`; `DATA_VERSAO` é a data da versão e dela sai o ano do rodapé (`ferramentas/validar.mjs` verifica tudo). Ao gerar os instaladores (*Actions → Gerar instaladores*), indicar o mesmo número.

### Versões para distribuir

- **HTML autónomo** (um só ficheiro, offline): `node ferramentas/gerar-autonomo.mjs dist`. O sítio publica também `Actividades-Formativas-e-Cientificas.html` e `Actividades-portatil.zip` (HTML + instruções), com ligações no rodapé.
- **Instalador `.bat` para Windows** (`Instalador-Windows.zip`, publicado no sítio e nas *releases*): extrair o ZIP e executar `Instalar.bat`; instala em `C:\Apps\Actividades Área C` e cria atalhos com o ícone no Ambiente de trabalho e no menu Iniciar, sem direitos de administrador. Código em `ferramentas/instalador-windows/`; gerado por `node ferramentas/gerar-instalador-windows.mjs <pasta>`.
- **Instaladores nativos** (Windows `.exe`, macOS `.dmg`, Linux `.AppImage`/`.deb`; `.exe` ~1 MB, `.dmg` ~7 MB, `.deb` ~2 MB; o `.AppImage` é maior, ~77 MB, porque leva as bibliotecas consigo; em vez de ~120 MB com Electron), em [`aplicacao/`](aplicacao/) (Tauri): GitHub → *Actions → Gerar instaladores → Run workflow*, indicando a versão. Cria uma *release* com os instaladores e o ZIP. Não estão assinados digitalmente (ver `ferramentas/NOTAS-instalacao.md`). Localmente (com Rust e Node): `cd aplicacao && npm install && npm run instaladores`.

### Como editar os dados

Todos os dados estão em [`actividades/data/actividades.json`](actividades/data/actividades.json).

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
node ferramentas/gerar-ics.mjs
```
Sem dependências. O JavaScript são módulos ES nativos.
