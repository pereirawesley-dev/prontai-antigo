<?php
// utils.php - Ferramentas Globais do Sistema

/**
 * Envia dados para um Webhook do n8n
 * @param string $webhookUrl A URL do workflow do n8n
 * @param array $data Os dados a serem enviados (JSON)
 * @return bool
 */
function sendToN8N($webhookUrl, $data) {
    // Inicializa o CURL
    $ch = curl_init($webhookUrl);
    
    // Configurações para envio POST JSON
    curl_setopt($ch, CURLOPT_POST, 1);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data));
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        'Content-Type: application/json',
        'X-Source: Prontai-System' // Cabeçalho para segurança extra no n8n
    ]);
    
    // Configurações de Retorno
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    
    // Timeout curto (1s) para não travar o site esperando o n8n
    // O n8n que se vire para processar, o PHP só entrega e segue a vida.
    curl_setopt($ch, CURLOPT_TIMEOUT_MS, 1000); 
    
    $result = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    // Sucesso se o n8n responder 200 (OK)
    return $httpCode === 200;
}