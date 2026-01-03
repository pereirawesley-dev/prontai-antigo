<?php
// controllers/BaseController.php

class BaseController {
    protected $conn;
    protected $input;

    public function __construct($conn) {
        $this->conn = $conn;
        // Lê o JSON de entrada automaticamente
        $this->input = json_decode(file_get_contents("php://input"), true) ?? [];
        // Mescla com POST e GET para facilitar
        $this->input = array_merge($_GET, $_POST, $this->input);
        // Sanitiza tudo
        $this->input = $this->sanitizeRecursive($this->input);
    }

    // --- RESPOSTAS ---
    protected function sendJson($data, $code = 200) {
        if (ob_get_length()) ob_clean();
        header_remove();
        http_response_code($code);
        header('Content-Type: application/json; charset=utf-8');
        header('Access-Control-Allow-Origin: *');
        header('Access-Control-Allow-Credentials: true');
        echo json_encode($data);
        exit;
    }

    // --- SEGURANÇA (Rate Limit) ---
    protected function checkRateLimit($action_name, $limit = 10, $seconds = 60) {
        $identity = $_SESSION['user_id'] ?? $_SERVER['REMOTE_ADDR'];
        $key = 'rate_limit_' . $action_name . '_' . md5($identity);
        
        $current_time = time();
        
        if (!isset($_SESSION[$key])) {
            $_SESSION[$key] = ['count' => 0, 'start_time' => $current_time];
        }
        
        if ($current_time - $_SESSION[$key]['start_time'] > $seconds) {
            $_SESSION[$key] = ['count' => 0, 'start_time' => $current_time];
        }
        
        $_SESSION[$key]['count']++;
        
        if ($_SESSION[$key]['count'] > $limit) {
            header('HTTP/1.1 429 Too Many Requests');
            echo json_encode(['error' => 'Muitas tentativas. Aguarde um momento.']);
            exit;
        }
    }

    // --- HELPERS DE SESSÃO ---
    protected function getUserId() { return $_SESSION['user_id'] ?? 0; }
    protected function isLoggedIn() { return ($this->getUserId() > 0); }
    protected function isAdmin() { return ($_SESSION['user_role'] ?? 'user') === 'admin'; }

    // --- HELPERS HTTP (Para OAuth) ---
    protected function httpGet($url, $headers = []) {
        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_HTTPHEADER, array_merge(['User-Agent: ProntaiApp'], $headers));
        $response = curl_exec($ch);
        curl_close($ch);
        return json_decode($response, true);
    }

    protected function httpPost($url, $data, $headers = []) {
        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_POST, 1);
        curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query($data));
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_HTTPHEADER, array_merge(['Content-Type: application/x-www-form-urlencoded', 'User-Agent: ProntaiApp'], $headers));
        $response = curl_exec($ch);
        curl_close($ch);
        return json_decode($response, true);
    }

    // --- UTILITÁRIOS ---
    private function sanitizeRecursive($data) {
        if (is_array($data)) return array_map([$this, 'sanitizeRecursive'], $data);
        return htmlspecialchars(trim($data ?? ''), ENT_QUOTES, 'UTF-8');
    }
}