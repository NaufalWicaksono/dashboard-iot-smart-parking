#include <WiFi.h>
#include <ArduinoOTA.h>
#include <PubSubClient.h>
#include <ESP32Servo.h>

const char* ssid = "terserahlah";
const char* password = "123456789";

const char* mqtt_server = "10.12.217.193";
const int mqtt_port = 1883;

WiFiClient espClient;
PubSubClient mqtt(espClient);

#define TRIG1 4
#define ECHO1 18

#define TRIG2 13
#define ECHO2 34

#define TRIG3 14
#define ECHO3 35

#define SERVO_PIN 23

Servo servo;

const int POSISI_TUTUP = 0;
const int POSISI_BUKA = 90;

const unsigned long DURASI_BUKA = 5000;

bool servoTerbuka = false;
unsigned long waktuServoBuka = 0;

enum StatusSlot {
  UNKNOWN,
  EMPTY,
  OCCUPIED
};

StatusSlot statusSlot[3] = {
  UNKNOWN,
  UNKNOWN,
  UNKNOWN
};

void setupOTA() {
  ArduinoOTA.setHostname("ESP32-PALANG");
  ArduinoOTA.setPassword("OTA-Palang-2026");
  ArduinoOTA.begin();
  Serial.println("[OK] OTA READY");
}

float bacaJarak(int trigPin, int echoPin) {
  digitalWrite(trigPin, LOW);
  delayMicroseconds(3);
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);

  unsigned long durasi = pulseIn(echoPin, HIGH, 25000);
  if (durasi == 0) return -1;

  return durasi * 0.0343 / 2;
}

void kirimStatusSlot(int nomor) {
  if (!mqtt.connected()) return;
  if (statusSlot[nomor - 1] == UNKNOWN) return;

  String topic = "smartparking/slot/" + String(nomor);
  String pesan = (statusSlot[nomor - 1] == OCCUPIED) ? "OCCUPIED" : "EMPTY";

  if (mqtt.publish(topic.c_str(), pesan.c_str(), true)) {
    Serial.printf("[MQTT] Slot %d terkirim: %s\n", nomor, pesan.c_str());
  }
}

void kirimJarakSlot(int nomor, float jarak) {
  if (!mqtt.connected()) return;
  if (jarak < 0) return;

  String topic = "smartparking/slot/" + String(nomor) + "/distance";
  String pesan = String(jarak, 2);

  mqtt.publish(topic.c_str(), pesan.c_str());
}

void updateSlot(int nomor, float jarak) {
  if (jarak < 0) {
    Serial.printf("[SLOT %d] Tidak ada echo\n", nomor);
    return;
  }

  kirimJarakSlot(nomor, jarak);

  StatusSlot statusBaru = statusSlot[nomor - 1];

  if (jarak <= 5) {
    statusBaru = OCCUPIED;
  } else if (jarak > 10) {
    statusBaru = EMPTY;
  }

  if (statusBaru == UNKNOWN) return;

  if (statusBaru != statusSlot[nomor - 1]) {
    statusSlot[nomor - 1] = statusBaru;

    Serial.printf("[SLOT %d] %.2f cm - %s\n",
                  nomor, jarak,
                  statusBaru == EMPTY ? "EMPTY" : "OCCUPIED");

    kirimStatusSlot(nomor);
  }
}

void callback(char* topic, byte* payload, unsigned int length) {
  String pesan = "";
  for (unsigned int i = 0; i < length; i++) {
    pesan += (char)payload[i];
  }

  Serial.println("[MQTT] PESAN DITERIMA");
  Serial.print("Topic: ");
  Serial.println(topic);
  Serial.print("Payload: ");
  Serial.println(pesan);

  if ((String(topic) == "smartparking/gate/in/cmd" || String(topic) == "smartparking/palang") && (pesan == "OPEN" || pesan.indexOf("\"command\":\"OPEN\"") >= 0)) {
     if (mqtt.connected()) mqtt.publish("smartparking/gate/in/status", "OPEN");
    servo.write(POSISI_BUKA);
    servoTerbuka = true;
    waktuServoBuka = millis();
    Serial.println("[PALANG] Perintah OPEN diterima!");
  }
}

unsigned long waktuReconnectMQTT = 0;

void reconnectMQTT() {
  if (WiFi.status() != WL_CONNECTED) return;
  if (mqtt.connected()) return;
  if (millis() - waktuReconnectMQTT < 3000) return;

  waktuReconnectMQTT = millis();
  Serial.println("[MQTT] Menghubungkan ke broker...");

  String clientID = "ESP32-PALANG-";
  clientID += String((uint32_t)ESP.getEfuseMac(), HEX);

  if (mqtt.connect(clientID.c_str())) {
    Serial.println("[MQTT] BERHASIL TERHUBUNG!");
    mqtt.subscribe("smartparking/gate/in/cmd");
     mqtt.subscribe("smartparking/palang");
    Serial.println("[MQTT] Subscribe berhasil.");

    for (int i = 1; i <= 3; i++) {
      kirimStatusSlot(i);
    }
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

void kontrolServo() {
  if (servoTerbuka && millis() - waktuServoBuka >= DURASI_BUKA) {
    servo.write(POSISI_TUTUP);
    servoTerbuka = false;
    Serial.println("[SERVO] Palang ditutup kembali.");
  }
}

void setup() {
  Serial.begin(115200);

  pinMode(TRIG1, OUTPUT);
  pinMode(ECHO1, INPUT);
  pinMode(TRIG2, OUTPUT);
  pinMode(ECHO2, INPUT);
  pinMode(TRIG3, OUTPUT);
  pinMode(ECHO3, INPUT);

  servo.setPeriodHertz(50);
  servo.attach(SERVO_PIN, 500, 2400);
  servo.write(POSISI_TUTUP);
  Serial.println("[OK] SERVO READY");

  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);
  Serial.print("[WIFI] Menghubungkan");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\n[WIFI] BERHASIL TERHUBUNG!");
  Serial.print("IP Address: ");
  Serial.println(WiFi.localIP());

  setupOTA();

  mqtt.setServer(mqtt_server, mqtt_port);
  mqtt.setCallback(callback);
  mqtt.setBufferSize(256);
  mqtt.setKeepAlive(30);

  Serial.println("[OK] MQTT CONFIGURED");
  Serial.println("SMART PARKING SYSTEM ESP32 #1 READY");
}

unsigned long waktuBacaSensor = 0;
unsigned long waktuKirimStatus = 0;

void loop() {
  ArduinoOTA.handle();
  cekWiFi();
  reconnectMQTT();

  if (mqtt.connected()) {
    mqtt.loop();
  }

  if (mqtt.connected() && millis() - waktuKirimStatus >= 5000) {
    waktuKirimStatus = millis();
    for (int i = 1; i <= 3; i++) {
      kirimStatusSlot(i);
    }
  }

  kontrolServo();

  if (millis() - waktuBacaSensor >= 250) {
    waktuBacaSensor = millis();

    float jarak1 = bacaJarak(TRIG1, ECHO1);
    delay(60);
    float jarak2 = bacaJarak(TRIG2, ECHO2);
    delay(60);
    float jarak3 = bacaJarak(TRIG3, ECHO3);

    updateSlot(1, jarak1);
    updateSlot(2, jarak2);
    updateSlot(3, jarak3);
  }
}
