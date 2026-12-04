# Eixo → Córtex: resumo mensal (DRE simplificado)

Dois passos no repositório do **Eixo** (`vitorrix/eixo`). Nada além disso muda.

## 1. Arquivo novo
Copiar `cortexResumo.js` (desta pasta) para `src/modules/relatorios/cortexResumo.js`, sem alterar nada.

## 2. `src/main.js`: duas linhas
Adicionar o import junto dos outros:

```js
import { iniciarResumoCortex } from './modules/relatorios/cortexResumo.js'
```

e trocar o bloco final por:

```js
onSessionReady((perfil) => {
  initRouter()
  iniciarResumoCortex(perfil)
})
```

(`onSessionReady` já entrega o perfil ao callback; hoje o callback o ignora.)

## O que acontece
- Só o usuário **master** grava. Ao abrir o Eixo, 8 segundos depois, e depois a cada 1 hora.
- Grava `relatorios/cortex-AAAA-MM` com o DRE do mês atual (e um resumo do mês anterior).
- Usa `lancamentosNoPeriodo`, `totalGrupo`, `somaCategoria` e `categoriasDoGrupo` (as mesmas funções
  da tela Relatórios > DRE), em regime de caixa: só entra o que foi liquidado, pela data de liquidação.
- A coleção `relatorios` já tem regra: leitura com permissão de relatórios, escrita só do master.
  **Nenhuma regra do Firestore precisa mudar.**
- Se falhar, só aparece no console (`[Córtex] resumo não gravado`).

## Custo
Duas consultas por execução (liquidados do mês e do mês anterior, só pelo campo `dataLiquidacao`,
sem índice composto) mais a leitura de `configuracoes/operacoes`. Só grava se o resultado mudou.
