# Hipócrates

Banco de questões para residência médica: filtro por assunto, instituição, ano, região e finalidade; listas e simulados; caderno de erros com revisão espaçada; flashcards; e acompanhamento de desempenho.

Construído sobre a base da LAMMI (o README antigo está em `README-LAMMI.md`).

## Rodar

```bash
npm install
npm run build:index   # gera public/data/index.json a partir das questões
npm run dev
```

A árvore de assuntos do filtro (grande área > especialidade > tema) vem de `scripts/taxonomia.csv`, a taxonomia própria do Hipócrates. As questões herdadas da LAMMI chegam aos temas novos primeiro pela tabela por questão `scripts/mapa-questoes-lammi.csv` (para as que estão no arquivo errado), depois pela tabela por arquivo `scripts/mapa-arquivos-lammi.csv` e, se o arquivo não estiver lá, pela tabela por tema `scripts/mapa-temas-lammi.csv`. Depois de mudar qualquer um deles, rode `npm run build:index` e troque `ARVORE_ASSUNTOS` em `src/lib/store.tsx`, para que filtros salvos com a árvore antiga sejam zerados.

Sem `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` o app funciona em modo convidado: o progresso fica no navegador.

## Telas

| Rota | O que faz |
|---|---|
| `/` | Início: meta do dia, sequência, revisões pendentes, atalhos |
| `/questoes` | Filtro com abas e contagem ao vivo; criar lista ou simulado; ver questões |
| `/questoes/resolver` | Resolução com paginação, letra A−/A+, riscar alternativa, atalhos de teclado, histórico, virar flashcard |
| `/listas` | Pastas, listas e simulados; duplicar (toda, só erradas, só certas…); provas na íntegra |
| `/simulados/:id` | Simulado cronometrado, entrega, resultado por especialidade e revisão |
| `/caderno-de-erros` | Erros com motivo e anotação; voltam em 1, 3, 7 e 15 dias e saem após 2 acertos seguidos |
| `/flashcards` | Baralhos, revisão SM-2 e flashcards próprios |
| `/desempenho` | Acerto por área, evolução semanal, onde focar, dias de estudo |

## Organização do código

- `src/app/` páginas
- `src/ui/` casca (barra lateral, topo, busca), componentes e ícones próprios
- `src/lib/qindex.ts` índice compacto das questões, filtros e contagens
- `src/lib/store.tsx` dados do aluno (localStorage por usuário)
- `scripts/build-index.mjs` gera o índice
- `supabase/migrations/` tabelas para sincronizar os dados do aluno (para revisão, não aplicadas)

## Identidade

Azul-marinho, preto e dourado. Tema escuro por padrão, tema claro no botão do topo. Fontes Cinzel (marca) e Manrope (texto).
