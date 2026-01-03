<?php
require_once __DIR__ . '/BaseController.php';

class ShortenerController extends BaseController {

    public function handle($action) {
        // Permite que qualquer um (logado ou não) encurte links públicos do site
        // Se quiser restringir, descomente: if (!$this->isLoggedIn()) ...

        switch ($action) {
            case 'shorten_url':
                $this->createShortLink();
                break;
        }
    }

    private function createShortLink() {
        $url = $this->input['url'] ?? '';
        
        // 1. Validação de Segurança (Só permite encurtar links do Prontai)
        // Isso evita que usem seu site para mascarar vírus/phishing externos
        if (strpos($url, BASE_URL) !== 0) {
            $this->sendJson(['error' => 'Apenas links internos do Prontai são permitidos.'], 400);
        }

        // 2. Verifica se esse link já foi encurtado antes (evita duplicidade)
        $stmt = $this->conn->prepare("SELECT code FROM short_links WHERE original_url = ? LIMIT 1");
        $stmt->execute([$url]);
        $existing = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($existing) {
            $this->sendJson([
                'success' => true, 
                'short_url' => BASE_URL . 's/' . $existing['code']
            ]);
        }

        // 3. Gera novo código único
        $code = $this->generateUniqueCode();

        // 4. Salva no banco
        $userId = $this->isLoggedIn() ? $this->getUserId() : null;
        
        $stmt = $this->conn->prepare("INSERT INTO short_links (code, original_url, user_id) VALUES (?, ?, ?)");
        if ($stmt->execute([$code, $url, $userId])) {
            $this->sendJson([
                'success' => true, 
                'short_url' => BASE_URL . 's/' . $code
            ]);
        } else {
            $this->sendJson(['error' => 'Erro ao salvar link.'], 500);
        }
    }

    private function generateUniqueCode($length = 6) {
        $chars = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
        $max = strlen($chars) - 1;
        
        // Tenta gerar até achar um livre (colisão é rara com 6 chars)
        for ($i = 0; $i < 5; $i++) {
            $code = '';
            for ($j = 0; $j < $length; $j++) {
                $code .= $chars[random_int(0, $max)];
            }
            
            // Verifica se existe
            $stmt = $this->conn->prepare("SELECT id FROM short_links WHERE code = ?");
            $stmt->execute([$code]);
            if (!$stmt->fetch()) {
                return $code;
            }
        }
        throw new Exception("Falha ao gerar código único.");
    }
}