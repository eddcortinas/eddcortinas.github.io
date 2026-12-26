# Servidor da nota fiscal da EDD (`nfe.js`, Cloudflare Worker)

É um worker separado do `edd-acessos` (login e orçamentos): o certificado fica isolado nele.

Esta pasta começa com `_`, então o GitHub Pages não publica no site.
O repositório é público: **nenhuma senha, certificado ou chave fica aqui.** Tudo isso vai só no painel da Cloudflare.

## O que faz
- Recebe do gerador (`orcamento.html`, botão **Emitir nota**) o cliente e os itens já conferidos na prévia.
- Monta a NF-e 4.00 (modelo 55), assina com o certificado A1 da EDD (XML-DSig, RSA-SHA1, C14N) e manda
  para a SVRS, que autoriza as notas do Ceará. Modo síncrono: a resposta já volta com o protocolo.
- Guarda o XML autorizado (`nfeProc`) no KV e devolve para o gerador, que guarda no documento e gera a DANFE.
- Por enquanto: **Simples Nacional** (CRT 1, CSOSN 102), venda dentro do Ceará, cliente no Ceará.
  Venda para outro estado (CFOP 6xxx, DIFAL) fica para depois, com a regra confirmada pelo contador.
- Começa no **ambiente de teste** (homologação, nota sem valor fiscal). Só emite nota de verdade com `AMBIENTE=1`.

## Rotas (todas pedem o cabeçalho `X-Senha-Nfe`)
- `GET /config`: mostra o que está configurado (ambiente, certificado, conexão, IE, numeração).
- `GET /status`: pergunta à Sefaz se o serviço está no ar (bom para o primeiro teste do certificado).
- `POST /emitir`: emite a nota. Resposta: `{ autorizada, cStat, motivo, chave, numero, serie, protocolo, valor, data, ambiente, xml }`.
- `GET /xml?chave=...`: baixa de novo o XML de uma nota autorizada.

## Como publicar (uma vez)
1. **Certificado em PEM.** O A1 vem num arquivo `.pfx` (ou `.p12`) com senha. No computador onde ele está:
   ```
   openssl pkcs12 -in certificado.pfx -clcerts -nokeys -out cert.pem
   openssl pkcs12 -in certificado.pfx -nocerts -nodes -out chave-tmp.pem
   openssl pkey -in chave-tmp.pem -out key.pem      # chave em PKCS#8 ("BEGIN PRIVATE KEY")
   ```
   (Certificado antigo pode pedir `-legacy` nos dois primeiros comandos.) Nunca mandar esses arquivos por chat ou e-mail.
2. **Worker** `edd-nfe` na conta da Cloudflare, colando `nfe.js` como módulo ES.
3. **Conexão com a Sefaz (mTLS):** `npx wrangler mtls-certificate upload --cert cert.pem --key key.pem --name edd-a1`
   e ligar no worker com o nome `SEFAZ` (`mtls_certificates = [{ binding = "SEFAZ", certificate_id = "<id>" }]`).
4. **Segredos** (Settings → Variables and Secrets, tipo *Secret*):
   `CERT_PEM` = conteúdo de `cert.pem`, `CERT_KEY` = conteúdo de `key.pem`, `SENHA_NFE` = uma senha forte para o gerador.
5. **Variáveis:** `EMIT_IE` = inscrição estadual da EDD (só números); `AMBIENTE` = `2` (teste); `SERIE` = `1`.
6. **KV:** criar o namespace `edd-nfe` e ligar com o nome `NFE` (numeração e XMLs).
7. Apagar `cert.pem`, `chave-tmp.pem` e `key.pem` do computador.

## Testar
1. No gerador: **Emitir nota** → **Servidor da nota** → endereço do worker e a senha → **Testar conexão**.
   Esperado: `Sefaz (teste): 107 - Servico em Operacao`.
2. Fazer um pedido de teste e **Enviar para a Sefaz**. Esperado: `100 - Autorizado o uso da NF-e`.
   Rejeições comuns no começo: 213 (CNPJ do certificado diferente do emitente), 209/230 (IE do emitente),
   778/779 (NCM inválido), 539 (número repetido).
3. Baixar a DANFE e o XML no bloco **Nota fiscal** do documento.

## Antes de ligar para valer (`AMBIENTE=1`)
- NCM, CFOP e CSOSN de cada perfil conferidos pelo contador (botão **Cadastro fiscal** no gerador).
- Trocar a senha da nota pelo login do gerador (o token do `edd-acessos`), para cada pessoa usar o próprio acesso.
- Número pulado (rejeitado ou com erro) precisa de inutilização; cancelamento e carta de correção ainda não existem.
- Reforma Tributária: em 2026 o Simples não preenche IBS/CBS (campos opcionais no leiaute PL_010b). Acompanhar as notas técnicas para 2027.
