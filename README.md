# Diagnóstico de Dependência Digital

LP e dashboard estáticos para avaliar a autonomia digital da empresa. O repositório publica no domínio [diagnostico-dependencia-digital.maquinaderesultados.com.br](https://diagnostico-dependencia-digital.maquinaderesultados.com.br).

## Fluxo atual

1. `index.html` apresenta as oito perguntas e recolhe nome, e-mail, empresa e cargo antes de abrir o resultado.
2. O formulário não envia nem persiste dados. Os campos de contato são usados apenas localmente nesta demonstração.
3. A navegação abre `dashboard.html?r=SSPN...`, com exatamente oito códigos: `S` = Sim, `P` = Parcialmente, `N` = Não.
4. O dashboard recalcula o índice a partir das respostas e exibe a pontuação e cada resposta. A URL não contém nome, e-mail, empresa ou cargo.

O índice mede autonomia: **Sim = 12,5**, **Parcialmente = 6,25**, **Não = 0**. Faixas: 0–39 dependência alta, 40–69 autonomia em construção, 70–100 boa autonomia. Quanto menor a pontuação, maior a necessidade de reduzir a dependência digital.

Exemplo de link de resultado: `https://diagnostico-dependencia-digital.maquinaderesultados.com.br/dashboard.html?r=SPNSSPPN`. Qualquer pessoa com o link consegue ver as oito respostas; não compartilhe dados identificáveis junto dele.

## Envio futuro por e-mail e FluentCRM

Para ativar o envio depois, será necessário um endpoint HTTPS de servidor entre a LP e o FluentCRM, além de um provedor de saída de e-mail SMTP ou API. O endpoint deverá:

- validar nome, e-mail, empresa, cargo, consentimento e as oito respostas;
- registrar ou atualizar o contato no FluentCRM, guardar as respostas e o índice, e aplicar a tag `lp_diagnostico_dependencia_digital`;
- preservar o status de inscrição existente e não inscrever automaticamente na newsletter;
- gerar o link absoluto do dashboard com o parâmetro `r` e enviar esse link, sem PDF, à pessoa e a `alex@maquinaderesultados.com.br`;
- aplicar proteção contra abuso e guardar credenciais somente em variáveis de ambiente/segredos do servidor.

Também serão necessários domínio de remetente verificado e os registros de autenticação de e-mail (SPF/DKIM; DMARC recomendado). O endereço MCP do Drop Studio (`/wp-json/dsf/v1/mcp`) é um endpoint para ferramentas MCP, não um destino de submissão pública do navegador; não o coloque em `index.html`.

## Domínio

O CNAME raiz `CNAME` aponta para `diagnostico-dependencia-digital.maquinaderesultados.com.br`. No GitHub Pages, o domínio personalizado já foi salvo; a validação DNS e a emissão de certificado HTTPS podem levar algum tempo. Ative **Enforce HTTPS** quando o GitHub habilitar a opção.

## Privacidade

O parâmetro `r` contém somente os oito códigos de resposta, sem dados de contato. Mesmo assim, qualquer pessoa com a URL pode abrir o resultado. A pergunta sobre o custo de reconstrução é uma autopercepção: o dashboard não inventa nem estima um valor financeiro.

