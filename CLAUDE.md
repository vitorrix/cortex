# CÓRTEX — controle pessoal de vida

## O que é
Um "cérebro fora do corpo": dashboard pessoal em forma de cérebro navegável. O centro sou eu; o cérebro se divide em áreas da vida; cada área se abre em galhos (subáreas); cada galho guarda dados reais com histórico. Cada nó mostra um status por cor (verde em dia, amarelo atenção, vermelho crítico, cinza parado) para eu ver em 2 segundos onde preciso agir. Também vai servir para o planejamento de 2027 (metas do ano por área).

## Repositório e hospedagem
- Criar o repositório vitorrix/cortex no GitHub, público (como meus outros projetos com GitHub Pages). Nenhum dado pessoal entra no código: todo dado fica no Firestore, protegido por login.
- Publicar via GitHub Pages em cortex.barukstore.com.br (arquivo CNAME no repo). O registro DNS no Registro.br eu faço manualmente: me diga exatamente o que cadastrar.
- Stack igual à da Secretina: HTML + JS puro, sem framework, Firebase Auth + Firestore via SDK web.

## Base visual (não redesenhar)
O arquivo cortex-cerebro.html nesta pasta é o protótipo v0.2 aprovado. Ele é a base visual e de navegação:
- Painel escuro com estrelas; o cérebro é formado por ~1.500 pontos de luz, como show de drones. Ao entrar numa área, os pontos voam e se reorganizam na área com seus galhos; ao voltar, remontam o cérebro.
- Tipografia: números grandes, grossos e arredondados (estilo resumo do Apple Watch/Fitness) com rótulo em caixa alta; textos técnicos em fonte monoespaçada (cara de terminal/HUD).
- Cor por área: Financeiro #B6FF3B, Saúde #FF375F, Estudos #3FC8FF, Trabalho #FFD60A, Esportes #FF9F0A, Família #C277FF.
- Painel lateral do galho: KPIs, gráfico e histórico.
Os dados do protótipo são de exemplo e devem ser trocados por dados reais.

## Áreas (nível 1) e galhos
- Financeiro: Fluxo de caixa, Contas a pagar, Investimentos, Patrimônio, Empresas
- Saúde: Exames, Tratamentos, Pontos a melhorar, Consultas, Suplementos
- Estudos: Cursos, Leituras, Certificações, Idiomas
- Trabalho: Baruk Store, Rep. Oliveira, Software, Molda 3D
- Esportes: Treinos, Evolução corporal, Metas, Personal
- Família: Thais, João, Pais, Datas e eventos, Pets
As áreas e os galhos devem vir de configuração (documento no Firestore), não fixos no código, para eu poder criar áreas novas depois sem programar telas.

## Firebase: usar o MESMO projeto da Secretina
- Projeto: secretina-1d89a. Mesmo login, mesmo usuário: o Córtex enxerga meus dados sem integração extra.
- Adicionar cortex.barukstore.com.br aos domínios autorizados do Firebase Auth (me diga se eu preciso fazer isso pelo console).
- Dados próprios do Córtex em coleções separadas dentro do meu usuário, com prefixo cortex, por exemplo:
  - users/{uid}/cortex/config (áreas, galhos, metas)
  - users/{uid}/cortex_exames/{id} (data, laboratório, lista de marcadores com nome, valor, unidade, faixa mínima e máxima)

## Regras inegociáveis
1. O Córtex NUNCA escreve nas coleções da Secretina (perfil, config, lancamentos, agenda, investimentos). Só leitura.
2. O Córtex NÃO recalcula o financeiro a partir dos lançamentos. A Secretina tem regras delicadas (ciclo de fatura do cartão, parcelas como documentos individuais, diferença entre lancMesFatura e lancMesCaixa). O Córtex só exibe um resumo que a própria Secretina grava (ver Fase 1B).
3. CUIDADO com as regras do Firestore: o projeto é compartilhado. Não publicar um firestore.rules a partir deste repo que substitua as regras da Secretina. Antes de qualquer mudança de regras, baixe as regras atuais, mostre o que muda e espere minha aprovação.
4. Não mexer no repositório vitorrix/secretina sem me mostrar o plano antes. A Secretina está em correção de bugs.
5. Nada de chave de API, token ou dado pessoal no código.

## Fase 1 (escopo atual)
1A — Córtex:
- Login com Firebase Auth (mesma conta da Secretina).
- Cérebro navegável do protótipo, lendo áreas e galhos da configuração.
- Financeiro com dado real, lido do resumo mensal da Secretina. Status: vermelho se o saldo do mês for negativo; amarelo se houver conta vencendo em até 5 dias; verde caso contrário.
- Saúde > Exames: cadastrar exame manualmente (data, laboratório, marcadores) e ver o gráfico de cada marcador ao longo do tempo, com a faixa de referência. Marcador fora da faixa deixa Exames e Saúde em amarelo.
- As demais áreas aparecem no cérebro em cinza ("parado") até ganharem dados.

1B — Secretina (só depois de me mostrar o plano):
- Gravar um resumo em users/{uid}/resumo/{AAAA-MM} sempre que lançamentos mudarem: saldo de caixa do mês, entradas, saídas, contas a vencer nos próximos 5 e 30 dias, total investido. Calculado com as funções que a Secretina já usa, para os números baterem nos dois apps.

## Fora do escopo por enquanto
Upload de PDF de exame com extração por IA, registro por frase/áudio, metas de 2027, integração com agenda/treinos, outras áreas com dados. Ficam para as próximas fases.

## Pendências visuais conhecidas
- O contorno do cérebro está "oval com dobrinhas"; melhorar para um desenho mais anatômico depois.
- No celular o cérebro fica pequeno; avaliar versão vertical.

## Como quero trabalhar
- Primeiro passo: criar o repo, subir o protótipo como index.html, criar este CLAUDE.md, configurar o GitHub Pages e o CNAME, e me passar o que eu preciso fazer manualmente (DNS e console do Firebase).
- Depois, implementar a Fase 1A em etapas pequenas, testando cada uma, e me mostrar antes de seguir.
- Falar comigo em português, de forma direta.
