# Worker `edd-acessos` (Cloudflare) — versão para publicar

Esta pasta começa com `_`, então o GitHub Pages (Jekyll) **não** publica no site.
O repositório é público: por isso as chaves **não** estão aqui (`__COPIAR_DO_WORKER_ATUAL__`).

## O que esta versão muda (em relação à que está no ar até 16/10/2026)
- Numeração por mês, separada por tipo: `ORC 10/26-001` (orçamento) e `PED 10/26-001` (pedido).
- `GET /proximo-numero?tipo=Pedido&data=AAAA-MM-DD&ignorar=<id>` devolve o próximo do mês e do tipo.
- `POST /orcamentos`: guarda a data do documento (metadado `dt`); documento novo com número automático já usado ganha o seguinte.
- `GET /orcamentos`: devolve também `data`.
- `POST /orcamentos/renumerar` (só admin): `{aplicar:false}` mostra a prévia, `{aplicar:true}` grava.
- O gerador (`js/orcamento.js`) já está publicado e funciona com a versão antiga e com a nova.
- **Financeiro (dez/2026):** `GET /financeiro` e `POST /financeiro` (só admin) guardam as contas a pagar e a receber
  na chave `fin:contas` do KV (`{ contas, versao }`). O `POST` recebe só o que mudou (`{ salvar: [conta...], apagar: [id...] }`)
  e cada conta passa por `contaValida` (os mesmos campos e limites de `limparConta` em `js/fin-dados.js`).
  Sem essas rotas, o gerador avisa e mostra só o Resumo e as Contas a receber (os recibos dos pedidos).
- **Data de pronto na Produção (dez/2026):** `POST /orcamentos/pronto` (`{ id, pronto: "AAAA-MM-DD" | "" }`) guarda a data
  no metadado `pr` (não mexe em `a`); `GET /orcamentos` devolve `pronto`; `POST /orcamentos` mantém o `pr`.
  Sem essa rota, o gerador guarda a data só no aparelho (localStorage `edd-orcamento-pronto`) e avisa.

- **Instalação na Produção (dez/2026):** `POST /orcamentos/instalacao` (`{ id, instalacao: "AAAA-MM-DD" | "", periodo: "manha" | "tarde" | "", montador: "Nome" }`)
  guarda o dia no metadado `in`, o período no `ip` e o montador no `im` (não mexe em `a`); `GET /orcamentos` devolve `instalacao`, `periodo` e `montador`;
  `POST /orcamentos` mantém os dois. Sem essa rota, o gerador guarda só no aparelho (localStorage `edd-orcamento-instalacao`) e avisa.

- **Orçamento convertido em pedido (dez/2026):** quando um orçamento salvo vira pedido, o gerador manda no resumo
  `origem` (nº do orçamento, campo "Veio do orçamento nº") e `convertido` (dia). O `POST /orcamentos` guarda nos metadados
  `oc` e `cv` (só em pedido; gerador antigo, que não manda `origem`, mantém o que já estava ou usa o nº do orçamento salvo);
  `GET /orcamentos` devolve `origem` e `convertido`. O painel conta esse pedido como orçamento convertido, no mês do orçamento.
  O renumerar deixa reservados os nº em `oc`. Sem esta versão, só o aparelho que fez a conversão vê (localStorage `edd-orcamento-conversoes`).

- **Salvamento e numeração (dez/2026):** contador por mês e tipo (`cfg:seq:ORC 12/26-`), porque a lista do KV
  leva até 1 minuto para mostrar um documento novo e dois salvos em seguida ganhavam o mesmo número.
  `POST /orcamentos/renumerar` agora só renumera **orçamentos**: pedidos (tipo Pedido ou status Aprovado, Em produção,
  Pronto, Instalado) ficam com o número que têm, e os números deles são pulados. A resposta traz `pedidos`.
- **Função de cada acesso (dez/2026):** `POST /usuarios` recebe também `nome` e `papel` (`vendedor`, `financeiro` ou `instalador`);
  `POST /usuarios/papel` (`{ email, papel }`) troca a função sem mexer na senha; `GET /usuarios`, `/login` e `/eu` devolvem os dois.
  O servidor confere a função em cada pedido (ver `PAPEIS` no código). Acesso antigo, sem `papel`, vale como vendedor.
  **Publicar o worker antes do site:** com o worker antigo, todo acesso novo funciona como vendedor (o gerador avisa).

- **Login mais protegido (28/12/2026):** depois de 8 senhas erradas para o mesmo login (ou 30 no total) no mesmo aparelho ou
  internet, o servidor responde 429 e espera 15 minutos. O bloqueio fica no KV em `bloq:<código>` e some sozinho.
  Senhas passam a usar 100 mil voltas (campo `voltas` em `u:<email>`): as antigas continuam valendo e são regravadas
  quando a pessoa entra. **Depois disso, não voltar para um worker anterior:** ele não leria as senhas regravadas.
  Senha nova precisa de 10 caracteres. `ADMIN.voltas` = 10000 enquanto o `hash` do administrador for o atual.
- Em 12/12/2026 o worker no ar ainda era o de 14/10/2026 (contador simples `cfg:numero`, sem `dt`, `pr` nem `/financeiro`).

## Publicar só o Financeiro (quando o worker no ar ainda é o antigo)
Não precisa publicar a numeração nova junto. No código que está no ar (`workers_get_worker_code`):
1. Colar `RE_ID_CONTA`, `RE_DIA` e a função `contaValida` perto do topo (depois de `deB64url`).
2. Colar o bloco `GET /financeiro` / `POST /financeiro` logo depois da linha `if (!quem.adm) return [403, ...]`.
3. Publicar como no passo 2 abaixo (as chaves do código no ar ficam como estão; nada de commit com elas).
4. Testar: entrar como administrador, Painel → Financeiro → Contas a pagar → Nova conta, e recarregar a página.

## Como publicar (conversa com acesso à Cloudflare)
1. Ler o código atual (conector Cloudflare `workers_get_worker_code` de `edd-acessos`) e copiar dele
   os valores de `ADMIN.salt`, `ADMIN.hash` e `CHAVE` para os três `__COPIAR_DO_WORKER_ATUAL__`.
   **Nunca** fazer commit do arquivo com as chaves.
2. Publicar como módulo ES, conta eddcortinas@gmail.com, com o KV ligado como `USUARIOS`
   (namespace `edd-acessos-usuarios`, id `f632d2a9defb4a9f819de746ad29e8f5`).
   Pela API: `PUT /accounts/<conta>/workers/scripts/edd-acessos` (multipart com `metadata`:
   `{"main_module":"worker.js","bindings":[{"type":"kv_namespace","name":"USUARIOS","namespace_id":"f632d2a9defb4a9f819de746ad29e8f5"}],"compatibility_date":"2024-01-01"}`).
   Ou à mão: Workers & Pages → edd-acessos → Edit code → colar (em UTF-8) → Deploy.
3. Testar: login no gerador, "Novo orçamento" deve mostrar `ORC MM/AA-NNN`.
4. No gerador, "Meus orçamentos" → "Reorganizar numeração" (prévia e confirmação).
