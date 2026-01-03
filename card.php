<?php
// card.php - Gera imagem de compartilhamento dinâmica

require_once 'config.php';

if (!isset($_GET['id'])) exit;
$id = intval($_GET['id']);

$conn = getDBConnection();
if (!$conn) exit;

// Busca dados
$stmt = $conn->prepare("SELECT title, category FROM posts WHERE id = ?");
$stmt->execute([$id]);
$post = $stmt->fetch(PDO::FETCH_ASSOC);

if (!$post) exit;

// --- CONFIGURAÇÃO DA IMAGEM ---
$width = 1200;
$height = 630;
$im = imagecreatefromjpeg("thumbnail.jpg"); // Usa sua thumbnail padrão como fundo base
// OU, se preferir fundo preto sólido, descomente abaixo e comente a linha acima:
// $im = imagecreatetruecolor($width, $height);
// $bg = imagecolorallocate($im, 10, 10, 15); // Cor #0a0a0f
// imagefilledrectangle($im, 0, 0, width, $height, $bg);

// Cores
$white = imagecolorallocate($im, 255, 255, 255);
$blue = imagecolorallocate($im, 59, 130, 246); // Sua cor primary (#3b82f6)
$gray = imagecolorallocate($im, 161, 161, 170);

// Caminho da Fonte (ENVIE UM ARQUIVO .TTF PARA A PASTA ASSETS)
$fontRegular = __DIR__ . '/assets/font.ttf'; 
// Se não tiver fonte, usa sistema (ficará simples)
$useCustomFont = file_exists($fontRegular);

// 1. Desenha a Categoria (Badge style)
if ($useCustomFont) {
    // Desenha um retângulo arredondado simulado ou apenas texto colorido
    imagettftext($im, 20, 0, 60, 100, $blue, $fontRegular, mb_strtoupper($post['category']));
} else {
    imagestring($im, 5, 60, 80, strtoupper($post['category']), $blue);
}

// 2. Desenha o Título (Com quebra de linha)
$text = $post['title'];
$lines = wordwrap($text, 25, "\n"); // Quebra a cada 25 chars (ajuste conforme tamanho da fonte)

if ($useCustomFont) {
    imagettftext($im, 50, 0, 60, 200, $white, $fontRegular, $text); 
    // Nota: wordwrap simples não funciona bem com imagettftext, ideal é função customizada
    // Para simplificar este código, estou assumindo títulos curtos ou quebra simples.
    // Uma implementação robusta de wrap para GD é complexa, 
    // mas para MVP, vamos tentar imprimir direto.
} else {
    // Fonte padrão do PHP é pequena, mas funciona
    imagestring($im, 5, 60, 150, $text, $white);
}

// 3. Desenha Logo/Marca d'água no rodapé
if ($useCustomFont) {
    imagettftext($im, 18, 0, 60, 580, $gray, $fontRegular, "prontai.com");
} else {
    imagestring($im, 4, 60, 580, "prontai.com", $gray);
}

// Saída
$seconds_to_cache = 604800;
$ts = gmdate("D, d M Y H:i:s", time() + $seconds_to_cache) . " GMT";
header("Expires: $ts");
header("Pragma: cache");
header("Cache-Control: max-age=$seconds_to_cache"); 

header('Content-Type: image/jpeg');
imagejpeg($im);
imagedestroy($im);