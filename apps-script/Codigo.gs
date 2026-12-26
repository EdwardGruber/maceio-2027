/**
 * Maceió 2027 — guarda os registros na sua própria planilha Google e as fotos numa pasta privada do seu Drive.
 *
 * Instalação (o passo a passo completo está no README.md):
 *  1. Crie uma planilha e abra Extensões > Apps Script.
 *  2. Cole este arquivo, salve e rode a função configurar. Autorize quando o Google pedir. Ela mostra a chave de acesso.
 *  3. Implantar > Nova implantação > App da Web. Executar como: Eu. Quem pode acessar: Qualquer pessoa.
 *  4. Cole a URL e a chave no app.
 *
 * "Qualquer pessoa" só libera o endereço: sem a chave, nada é lido nem gravado.
 * Se este código mudar depois, a mudança só vale com versão nova: Implantar > Gerenciar implantações > Editar > Nova versão.
 */

var ABA = 'dados';
var CABECALHO = ['colecao', 'id', 'atualizadoEm', 'seq', 'excluido', 'json'];
var COL = { colecao: 0, id: 1, atualizadoEm: 2, seq: 3, excluido: 4, json: 5 };
var MAX_REGISTROS_POR_ENVIO = 1000;
var MAX_CELULA = 50000; // limite do Sheets para uma célula
var LINHAS_POR_AUMENTO = 500;
var NOME_DE_COLECAO = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
// Começa por letra ou número: nada que o Sheets possa tomar por fórmula.
var ID_DE_REGISTRO = /^[A-Za-z0-9][^\u0000-\u001f\u007f]{0,199}$/;

var PASTA_DAS_FOTOS = 'Maceió 2027 - fotos';
var ID_DE_FOTO = /^[a-z0-9-]{8,64}$/;
var BASE64 = /^[A-Za-z0-9+\/]+={0,2}$/;
var MAX_BASE64_CHEIA = 4000000; // cerca de 3 MB de imagem
var MAX_BASE64_MINI = 400000;
var MAX_MINIS_POR_LEITURA = 8;
var MAX_FOTOS_POR_EXCLUSAO = 100;

function configurar() {
  var planilha = SpreadsheetApp.getActiveSpreadsheet();
  if (!planilha) throw new Error('Abra este script pela planilha: Extensões > Apps Script.');
  obterAba_(planilha);
  var props = PropertiesService.getScriptProperties();
  var chave = props.getProperty('CHAVE');
  if (!chave) {
    chave = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    props.setProperty('CHAVE', chave);
  }
  props.setProperty('PLANILHA_ID', planilha.getId());
  prepararPasta_(props);
  Logger.log('Pronto. Chave de acesso do Maceió 2027 (guarde em segredo: ela vai só no app dos dois celulares e no gerador do PC):');
  Logger.log(chave);
  Logger.log('As fotos ficam na pasta "' + PASTA_DAS_FOTOS + '" do seu Drive. Ela é privada: não compartilhe a pasta nem mude o nome dos arquivos.');
  Logger.log('Próximo passo: Implantar > Nova implantação > App da Web. Executar como: Eu. Quem pode acessar: Qualquer pessoa. Depois, cole no app a URL que termina em /exec e esta chave.');
  return chave;
}

/** Rode só se a chave vazar: os aparelhos conectados precisarão da chave nova. */
function trocarChave() {
  PropertiesService.getScriptProperties().deleteProperty('CHAVE');
  return configurar();
}

function doGet() {
  return json_({ ok: true, app: 'maceio-2027' });
}

function doPost(e) {
  var pedido = null;
  try {
    pedido = JSON.parse(e.postData.contents);
  } catch (err) {
    // Pedido ilegível não traz chave: recebe a mesma resposta de quem errou a chave.
  }
  if (!chaveConfere_(pedido)) return json_({ ok: false, erro: 'chave' });
  try {
    if (pedido.acao === undefined) return json_(sincronizar_(pedido));
    if (pedido.acao === 'foto.gravar') return json_(gravarFoto_(pedido));
    if (pedido.acao === 'foto.ler') return json_(lerFotos_(pedido));
    if (pedido.acao === 'foto.apagar') return json_(apagarFotos_(pedido));
    return json_(pedidoRuim_('acao'));
  } catch (err) {
    return json_({ ok: false, erro: 'falha', detalhe: String(err && err.message || err) });
  }
}

/** Compara a chave inteira, sem parar na primeira letra diferente. */
function chaveConfere_(pedido) {
  var certa = PropertiesService.getScriptProperties().getProperty('CHAVE');
  var dada = pedido && pedido.chave;
  if (!certa || typeof dada !== 'string' || dada.length !== certa.length) return false;
  var diferenca = 0;
  for (var i = 0; i < certa.length; i++) diferenca |= certa.charCodeAt(i) ^ dada.charCodeAt(i);
  return diferenca === 0;
}

function pedidoRuim_(detalhe) {
  return { ok: false, erro: 'pedido', detalhe: detalhe };
}

/* ---------- registros ---------- */

function sincronizar_(pedido) {
  var mudancas = pedido.mudancas === undefined || pedido.mudancas === null ? [] : pedido.mudancas;
  if (!Array.isArray(mudancas) || mudancas.length > MAX_REGISTROS_POR_ENVIO) return pedidoRuim_('mudancas');

  // Registro que a planilha não aceitaria fica de fora sozinho, para não derrubar a gravação dos outros.
  var aceitas = [];
  var recusados = [];
  mudancas.forEach(function (m) {
    var linha = linhaDe_(m);
    if (linha) aceitas.push(linha);
    else recusados.push({ colecao: String(m && m.colecao).slice(0, 40), id: String(m && m.id).slice(0, 200), erro: 'pedido' });
  });

  var trava = LockService.getScriptLock();
  trava.waitLock(20000);
  try {
    var id = PropertiesService.getScriptProperties().getProperty('PLANILHA_ID');
    var aba = obterAba_(SpreadsheetApp.openById(id));
    var total = aba.getLastRow() - 1;
    var linhas = total > 0 ? aba.getRange(2, 1, total, CABECALHO.length).getValues() : [];

    var indice = {};
    var maiorSeq = 0;
    linhas.forEach(function (l, i) {
      indice[l[COL.colecao] + '|' + l[COL.id]] = i;
      maiorSeq = Math.max(maiorSeq, Number(l[COL.seq]) || 0);
    });

    var novoSeq = maiorSeq + 1;
    var primeiraAlterada = -1;
    var ultimaAlterada = -1;
    var novas = [];

    aceitas.forEach(function (linha) {
      var chaveLinha = linha[COL.colecao] + '|' + linha[COL.id];
      var pos = indice[chaveLinha];
      var existente = pos === undefined ? null : (pos < linhas.length ? linhas[pos] : novas[pos - linhas.length]);
      // A edição mais recente vence, registro por registro.
      if (existente && Number(existente[COL.atualizadoEm]) >= linha[COL.atualizadoEm]) return;
      linha[COL.seq] = novoSeq;
      if (pos === undefined) {
        indice[chaveLinha] = linhas.length + novas.length;
        novas.push(linha);
      } else if (pos >= linhas.length) {
        novas[pos - linhas.length] = linha;
      } else {
        linhas[pos] = linha;
        primeiraAlterada = primeiraAlterada < 0 ? pos : Math.min(primeiraAlterada, pos);
        ultimaAlterada = Math.max(ultimaAlterada, pos);
      }
    });

    if (primeiraAlterada >= 0) {
      aba.getRange(primeiraAlterada + 2, 1, ultimaAlterada - primeiraAlterada + 1, CABECALHO.length)
        .setValues(linhas.slice(primeiraAlterada, ultimaAlterada + 1));
    }
    if (novas.length) {
      acrescentar_(aba, linhas.length + 2, novas);
      linhas = linhas.concat(novas);
    }

    var desde = Math.max(0, Number(pedido.desde) || 0);
    var registros = [];
    var seqFinal = maiorSeq;
    linhas.forEach(function (l) {
      var s = Number(l[COL.seq]) || 0;
      seqFinal = Math.max(seqFinal, s);
      if (s <= desde) return;
      var dados = lerJson_(l[COL.json]);
      // Linha estragada à mão na planilha é pulada, em vez de travar os dois celulares.
      if (dados) registros.push({ colecao: String(l[COL.colecao]), id: String(l[COL.id]), atualizadoEm: Number(l[COL.atualizadoEm]), dados: dados });
    });

    var resposta = { ok: true, seq: seqFinal, registros: registros };
    if (recusados.length) resposta.recusados = recusados;
    return resposta;
  } finally {
    trava.releaseLock();
  }
}

/** Devolve a linha da planilha para a mudança, ou null se ela não puder ser guardada. */
function linhaDe_(m) {
  if (!m || typeof m !== 'object') return null;
  if (typeof m.colecao !== 'string' || !NOME_DE_COLECAO.test(m.colecao)) return null;
  if (typeof m.id !== 'string' || !ID_DE_REGISTRO.test(m.id)) return null;
  if (typeof m.atualizadoEm !== 'number' || !isFinite(m.atualizadoEm) || m.atualizadoEm <= 0) return null;
  if (!m.dados || typeof m.dados !== 'object' || Array.isArray(m.dados)) return null;
  var json = JSON.stringify(m.dados);
  if (json.length > MAX_CELULA) return null;
  return [m.colecao, m.id, m.atualizadoEm, 0, m.excluido ? 1 : 0, json];
}

function lerJson_(texto) {
  try {
    var dados = JSON.parse(String(texto));
    return dados && typeof dados === 'object' ? dados : null;
  } catch (err) {
    return null;
  }
}

function acrescentar_(aba, primeira, novas) {
  var falta = primeira + novas.length - 1 - aba.getMaxRows();
  if (falta > 0) aba.insertRowsAfter(aba.getMaxRows(), Math.max(falta, LINHAS_POR_AUMENTO));
  // Linha criada depois pode nascer sem o formato de texto das colunas.
  textoPuro_(aba, primeira, novas.length);
  aba.getRange(primeira, 1, novas.length, CABECALHO.length).setValues(novas);
}

/** Texto puro impede o Sheets de reinterpretar ids e JSON como data, número ou fórmula. */
function textoPuro_(aba, primeira, quantas) {
  aba.getRange(primeira, COL.colecao + 1, quantas, 2).setNumberFormat('@');
  aba.getRange(primeira, COL.json + 1, quantas, 1).setNumberFormat('@');
}

function obterAba_(planilha) {
  var aba = planilha.getSheetByName(ABA);
  if (!aba) {
    aba = planilha.insertSheet(ABA);
    aba.getRange(1, 1, 1, CABECALHO.length).setValues([CABECALHO]);
    aba.setFrozenRows(1);
    textoPuro_(aba, 1, aba.getMaxRows());
  }
  return aba;
}

/* ---------- fotos ----------
   O Drive fica fora da trava: é lento, e a trava só precisa proteger a planilha.
   Em vez dela, o nome do arquivo é o id criado no celular, e repetir um envio encontra o arquivo que já existe. */

function gravarFoto_(pedido) {
  if (!idDeFoto_(pedido.id)) return pedidoRuim_('id');
  if (!jpegEmBase64_(pedido.dados, MAX_BASE64_CHEIA)) return pedidoRuim_('dados');
  var temMini = pedido.mini !== undefined && pedido.mini !== null;
  if (temMini && !jpegEmBase64_(pedido.mini, MAX_BASE64_MINI)) return pedidoRuim_('mini');
  var pasta = pastaDasFotos_();
  guardarUmaVez_(pasta, pedido.id + '.jpg', pedido.dados);
  if (temMini) guardarUmaVez_(pasta, pedido.id + '_mini.jpg', pedido.mini);
  return { ok: true, id: pedido.id };
}

function lerFotos_(pedido) {
  var mini = pedido.tamanho === 'mini';
  if (!mini && pedido.tamanho !== 'cheia') return pedidoRuim_('tamanho');
  var ids = idsDeFoto_(pedido.ids, mini ? MAX_MINIS_POR_LEITURA : 1);
  if (!ids) return pedidoRuim_('ids');
  var fotos = {};
  var faltam = [];
  if (!ids.length) return { ok: true, fotos: fotos, faltam: faltam };
  var pasta = pastaDasFotos_();
  ids.forEach(function (id) {
    var achados = mini ? vivos_(pasta, id + '_mini.jpg') : [];
    if (!achados.length) achados = vivos_(pasta, id + '.jpg');
    if (achados.length) fotos[id] = Utilities.base64Encode(achados[0].getBlob().getBytes());
    else faltam.push(id);
  });
  return { ok: true, fotos: fotos, faltam: faltam };
}

function apagarFotos_(pedido) {
  var ids = idsDeFoto_(pedido.ids, MAX_FOTOS_POR_EXCLUSAO);
  if (!ids) return pedidoRuim_('ids');
  if (!ids.length) return { ok: true };
  var pasta = pastaDasFotos_();
  ids.forEach(function (id) {
    // Vai para a lixeira do Drive, de onde ainda dá para recuperar.
    vivos_(pasta, id + '.jpg').concat(vivos_(pasta, id + '_mini.jpg')).forEach(function (arquivo) {
      arquivo.setTrashed(true);
    });
  });
  return { ok: true };
}

function idDeFoto_(id) {
  return typeof id === 'string' && ID_DE_FOTO.test(id);
}

/** Devolve os ids sem repetição, ou null se a lista não servir. */
function idsDeFoto_(ids, maximo) {
  if (!Array.isArray(ids) || ids.length > maximo || !ids.every(idDeFoto_)) return null;
  return ids.filter(function (id, i) { return ids.indexOf(id) === i; });
}

/** Todo JPEG em base64 começa por "/9j/". */
function jpegEmBase64_(texto, maximo) {
  return typeof texto === 'string' && texto.length <= maximo && texto.length % 4 === 0 &&
    texto.indexOf('/9j/') === 0 && BASE64.test(texto);
}

function guardarUmaVez_(pasta, nome, base64) {
  if (!vivos_(pasta, nome).length) {
    pasta.createFile(Utilities.newBlob(Utilities.base64Decode(base64), 'image/jpeg', nome));
  }
  // Dois envios ao mesmo tempo podem criar dois arquivos: fica o mais antigo, o mesmo que a leitura escolhe.
  var todos = vivos_(pasta, nome);
  for (var i = 1; i < todos.length; i++) todos[i].setTrashed(true);
}

/** Arquivos com esse nome fora da lixeira, do mais antigo para o mais novo. */
function vivos_(pasta, nome) {
  var achados = [];
  var busca = pasta.getFilesByName(nome);
  while (busca.hasNext()) {
    var arquivo = busca.next();
    // A busca por nome também devolve o que está na lixeira.
    if (!arquivo.isTrashed()) achados.push(arquivo);
  }
  if (achados.length > 1) {
    achados.sort(function (a, b) {
      return a.getDateCreated().getTime() - b.getDateCreated().getTime() || (a.getId() < b.getId() ? -1 : 1);
    });
  }
  return achados;
}

function pastaDasFotos_() {
  var id = PropertiesService.getScriptProperties().getProperty('PASTA_ID');
  if (!id) throw new Error('Falta a pasta das fotos: rode a função configurar de novo.');
  var pasta = DriveApp.getFolderById(id);
  if (pasta.isTrashed()) throw new Error('A pasta das fotos está na lixeira do Drive: restaure a pasta ou rode a função configurar.');
  return pasta;
}

/** Cria a pasta uma vez só. Pasta nova no Drive é privada, e este script nunca muda o compartilhamento. */
function prepararPasta_(props) {
  var id = props.getProperty('PASTA_ID');
  if (!id) {
    props.setProperty('PASTA_ID', DriveApp.createFolder(PASTA_DAS_FOTOS).getId());
    return;
  }
  var pasta;
  try {
    pasta = DriveApp.getFolderById(id);
  } catch (err) {
    // Não cria outra por conta própria: se a falha for passageira, as fotos antigas ficariam para trás.
    throw new Error('Não consegui abrir a pasta das fotos. Tente de novo. Se ela foi apagada de vez, apague a propriedade PASTA_ID em Configurações do projeto > Propriedades do script e rode configurar outra vez.');
  }
  if (pasta.isTrashed()) pasta.setTrashed(false);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
