<?php
// config.php - Configurações Centrais e Conexão DB
// 1. Carregador de Variáveis de Ambiente (.env) manual
// (Necessário pois não estamos usando bibliotecas externas como phpdotenv)
function loadEnv($path) {
    if (!file_exists($path)) {
        // Em produção, as variáveis podem já estar setadas no servidor, então não é um erro fatal
        return; 
    }

    $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    foreach ($lines as $line) {
        // Ignora comentários
        if (strpos(trim($line), '#') === 0) continue;

        // Separa chave=valor
        if (strpos($line, '=') !== false) {
            list($name, $value) = explode('=', $line, 2);
            $name = trim($name);
            $value = trim($value);
            
            // Remove aspas se houver
            $value = trim($value, '"\'');

            // Define no ambiente do PHP
            if (!getenv($name)) {
                putenv("$name=$value");
                $_ENV[$name] = $value; // Opcional, para compatibilidade
            }
        }
    }
}

// Executa o carregamento do .env da raiz
loadEnv(__DIR__ . '/.env');

// 2. Definições Globais e Checagem de Ambiente
define('BASE_URL', 'https://prontai.com/');
date_default_timezone_set('America/Sao_Paulo');

// Define o modo: production (padrão) ou development (com fallbacks inseguros)
$appEnv = getenv('APP_ENV') ?: 'production';
define('APP_ENV', $appEnv);

// Função Auxiliar: Define constante ou causa erro fatal se for produção E o valor for vazio
function defineOrDie($name, $value, $fallback = null) {
    if (APP_ENV === 'production' && empty($value)) {
        // Em produção, se o valor de uma chave crítica (DB, Keys) não for encontrado, o sistema para.
        die("ERRO CRÍTICO: Variável de ambiente '$name' não definida no ambiente de produção.");
    }
    // Usa o valor do .env ou o fallback se for desenvolvimento
    define($name, $value ?: $fallback);
}

// 3. Credenciais (Agora controladas pelo APP_ENV)

// DB Credenciais (Cruciais)
defineOrDie('DB_HOST', getenv('DB_HOST'), '127.0.0.1'); // Fallback para 127.0.0.1 só em dev
defineOrDie('DB_NAME', getenv('DB_NAME'));
defineOrDie('DB_USER', getenv('DB_USER'));
defineOrDie('DB_PASS', getenv('DB_PASS'));

// OAuth Keys (Não críticas, mas melhor definir)
defineOrDie('GOOGLE_CLIENT_ID', getenv('GOOGLE_CLIENT_ID'));
defineOrDie('GOOGLE_CLIENT_SECRET', getenv('GOOGLE_CLIENT_SECRET'));

defineOrDie('DISCORD_CLIENT_ID', getenv('DISCORD_CLIENT_ID'));
defineOrDie('DISCORD_CLIENT_SECRET', getenv('DISCORD_CLIENT_SECRET'));

// SMTP Credenciais (Chaves Privadas)
defineOrDie('SMTP_HOST', getenv('SMTP_HOST'));
defineOrDie('SMTP_PORT', getenv('SMTP_PORT'));
defineOrDie('SMTP_USER', getenv('SMTP_USER'));
defineOrDie('SMTP_PASS', getenv('SMTP_PASS'));
defineOrDie('SMTP_SECURE', getenv('SMTP_SECURE'), 'ssl');

// Chave da API do Google Gemini
// Nota: Em dev, a chave 'MOCK_KEY' poderia ser o fallback para testar a chamada HTTP.
defineOrDie('GEMINI_API_KEY', getenv('GEMINI_API_KEY'));

// 4. Conexão PDO Reutilizável
function getDBConnection() {
    try {
        // Uso de constantes com verificação de definição. Se não definida, retorna '' (string vazia).
        $host = defined('DB_HOST') ? DB_HOST : '';
        $name = defined('DB_NAME') ? DB_NAME : '';
        $user = defined('DB_USER') ? DB_USER : '';
        $pass = defined('DB_PASS') ? DB_PASS : '';

        // Se o nome do DB estiver vazio, evitamos a tentativa de conexão
        if (empty($name) || empty($user)) {
             return null;
        }

        $conn = new PDO("mysql:host={$host};dbname={$name};charset=utf8mb4", $user, $pass);
        $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $conn->setAttribute(PDO::ATTR_EMULATE_PREPARES, false);
        return $conn;
    } catch (PDOException $e) {
        // Captura o erro de conexão real
        // Para debug: error_log("Erro de Conexão com DB: " . $e->getMessage());
        return null;
    }
}