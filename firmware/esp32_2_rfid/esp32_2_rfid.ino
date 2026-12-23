#include <WiFi.h>
#include <ArduinoOTA.h>
#include <SPI.h>
#include <MFRC522.h>
#include <PubSubClient.h>

const char* ssid = "terserahlah";
const char* password = "123456789";

const char* mqtt_server = "10.12.217.193";
const int mqtt_port = 1883;

WiFiClient espClient;
PubSubClient mqtt(espClient);

#define SS_PIN 5
#define RST_PIN 22

MFRC522 rfid(SS_PIN, RST_PIN);

#define R1 25
#define G1 26

#define R2 14
#define G2 27

#define R3 33
#define G3 32

bool slot1Kosong = false;
bool slot2Kosong = false;
bool slot3Kosong = false;

unsigned long lastTapTime = 0;
const unsigned long TAP_COOLDOWN = 3000;
String pendingCorrelationId = "";
String makeCorrelationId() {
  return String((uint32_t)ESP.getEfuseMac(), HEX) + "-" + String(millis());
}

void setupOTA() {
  ArduinoOTA.setHostname("ESP32-INDIKATOR");
  ArduinoOTA.setPassword("OTA-Indikator-2026");
  ArduinoOTA.begin();
  Serial.println("[OK] OTA READY");
}

void aturLED(int merah, int hijau, bool kosong) {
  digitalWrite(merah, kosong ? LOW : HIGH);
  digitalWrite(hijau, kosong ? HIGH : LOW);
}

void updateSemuaLED() {
  aturLED(R1, G1, slot1Kosong);
  aturLED(R2, G2, slot2Kosong);
  aturLED(R3, G3, slot3Kosong);
}

void callback(char* topic, byte* payload, unsigned int length) {
  String pesan = "";
  for (unsigned int i = 0; i < length; i++) {
    pesan += (char)payload[i];
  }

  Serial.println("\n[MQTT] PESAN DITERIMA");
  Serial.print("Topic: ");
  Serial.println(topic);
  Serial.print("Payload: ");
  Serial.println(pesan);

  String topik = String(topic);

  if (topik == "smartparking/rfid/out/result") {
    if (pesan.indexOf("AUTHORIZED") >= 0 && pendingCorrelationId.length() > 0) {
      Serial.println("[RFID OUT] AUTHORIZED untuk transaksi aktif");
      pendingCorrelationId = "";
    } else if (pesan.indexOf("DENIED") >= 0) {
      Serial.println("[RFID OUT] DENIED, palang tetap tertutup");
      pendingCorrelationId = "";
    }
    return;
  }

  if (topik == "smartparking/slot/1") {
    if (pesan == "EMPTY") slot1Kosong = true;
    else if (pesan == "OCCUPIED") slot1Kosong = false;
  } else if (topik == "smartparking/slot/2") {
    if (pesan == "EMPTY") slot2Kosong = true;
    else if (pesan == "OCCUPIED") slot2Kosong = false;
  } else if (topik == "smartparking/slot/3") {
    if (pesan == "EMPTY") slot3Kosong = true;
    else if (pesan == "OCCUPIED") slot3Kosong = false;
  }

  updateSemuaLED();
}

unsigned long waktuReconnectMQTT = 0;

void reconnectMQTT() {
  if (WiFi.status() != WL_CONNECTED) return;
  if (mqtt.connected()) return;
  if (millis() - waktuReconnectMQTT < 3000) return;

  waktuReconnectMQTT = millis();
  Serial.println("[MQTT] Menghubungkan ke broker...");

  String clientID = "ESP32-INDIKATOR-";
  clientID += String((uint32_t)ESP.getEfuseMac(), HEX);

  if (mqtt.connect(clientID.c_str())) {
    Serial.println("[MQTT] BERHASIL TERHUBUNG!");
     mqtt.subscribe("smartparking/rfid/out/result");
     mqtt.subscribe("smartparking/slot/1");
    mqtt.subscribe("smartparking/slot/2");
    mqtt.subscribe("smartparking/slot/3");
    Serial.println("[MQTT] Subscribe semua slot berhasil.");
  } else {
    Serial.print("[MQTT] Gagal. State: ");
    Serial.println(mqtt.state());
  }
}

unsigned long waktuCekWiFi = 0;

void cekWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  if (millis() - waktuCekWiFi >= 5000) {
    waktuCekWiFi = millis();
    Serial.println("[WIFI] Reconnecting...");
    WiFi.disconnect();
    WiFi.begin(ssid, password);
  }
}

void bacaRFID() {
  if (!rfid.PICC_IsNewCardPresent()) return;
  if (!rfid.PICC_ReadCardSerial()) return;

  if (millis() - lastTapTime < TAP_COOLDOWN) {
    Serial.println("[RFID] Cooldown aktif, tap diabaikan");
    rfid.PICC_HaltA();
    rfid.PCD_StopCrypto1();
    return;
  }
  lastTapTime = millis();

  String uid = "";
  for (byte i = 0; i < rfid.uid.size; i++) {
    if (rfid.uid.uidByte[i] < 0x10) uid += "0";
    uid += String(rfid.uid.uidByte[i], HEX);
  }
  uid.toUpperCase();

  Serial.println("\n============================");
  Serial.println("KARTU RFID TERDETEKSI!");
  Serial.print("UID: ");
  Serial.println(uid);
  Serial.println("============================");

  if (mqtt.connected()) {
    pendingCorrelationId = makeCorrelationId();
    String payload = uid + "|" + pendingCorrelationId;
    if (mqtt.publish("smartparking/rfid/out/uid", payload.c_str())) {
      Serial.println("[MQTT] UID berhasil dikirim ke backend!");
    } else {
      Serial.println("[MQTT] Gagal mengirim UID.");
    }
  } else {
    Serial.println("[MQTT] Belum terkoneksi!");
  }

  rfid.PICC_HaltA();
  rfid.PCD_StopCrypto1();
}

void setup() {
  Serial.begin(115200);

  pinMode(R1, OUTPUT);
  pinMode(G1, OUTPUT);
  pinMode(R2, OUTPUT);
  pinMode(G2, OUTPUT);
  pinMode(R3, OUTPUT);
  pinMode(G3, OUTPUT);
  updateSemuaLED();

  SPI.begin(21, 19, 23, 5);
  rfid.PCD_Init();
  delay(100);

  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);
  Serial.print("[WIFI] Menghubungkan");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\n[OK] WIFI READY");
  Serial.print("IP Address: ");
  Serial.println(WiFi.localIP());

  setupOTA();

  mqtt.setServer(mqtt_server, mqtt_port);
  mqtt.setCallback(callback);
  mqtt.setBufferSize(256);
  mqtt.setKeepAlive(30);

  Serial.println("[OK] MQTT CONFIGURED");
  Serial.println("[OK] RFID RC522 READY");
  Serial.println("[READY] Tempelkan kartu RFID...");
}

void loop() {
  ArduinoOTA.handle();
  cekWiFi();
  reconnectMQTT();

  if (mqtt.connected()) {
    mqtt.loop();
  }

  bacaRFID();
}
