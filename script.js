let pendingSettings = null;
let settingsTimer = null;
// 感測器數值
let temperature = 22;
let humidity = 20;

// 警示門檻
let tempLimit = 30;
let humiLimit = 75;

// 取得 HTML 元素
const tempDisplay = document.getElementById("temperature");
const humiDisplay = document.getElementById("humidity");
const statusDisplay = document.getElementById("status");

const tempSlider = document.getElementById("tempSlider");
const humiSlider = document.getElementById("humiSlider");

const rgbStrip = document.getElementById("rgb-strip");

// 建立20顆虛擬 RGB LED
for (let i = 0; i < 20; i++) {

    const led = document.createElement("div");
    led.className = "led";

    rgbStrip.appendChild(led);
}

// 更新畫面
function updateDashboard() {

    tempDisplay.textContent = temperature + "°C";
    humiDisplay.textContent = humidity + "%";

    let status;
    let color;

    // 判斷環境狀態
    if (temperature >= tempLimit &&
        humidity >= humiLimit) {

        status = "溫溼度皆過高";
        color = "#a855f7";

    } else if (temperature >= tempLimit) {

        status = "溫度過高";
        color = "#ef4444";

    } else if (humidity >= humiLimit) {

        status = "濕度過高";
        color = "#d5a415";

    } else {

        status = "環境正常";
        color = "#38845b";
    }

    // 更新狀態文字
    statusDisplay.textContent = status;
    statusDisplay.style.color = color;

    // 更新全部 RGB LED
    const leds = document.querySelectorAll(".led");

    leds.forEach(function (led) {
        led.style.backgroundColor = color;
    });
}

// 模擬溫度
tempSlider.addEventListener("input", function () {

    temperature = Number(tempSlider.value);
    updateDashboard();

});

// 模擬濕度
humiSlider.addEventListener("input", function () {

    humidity = Number(humiSlider.value);
    updateDashboard();

});

// 修改警示門檻

document.getElementById("applySettings")
    .addEventListener("click", function () {

        const tempInput = document.getElementById("tempLimit");
        const humiInput = document.getElementById("humiLimit");
        const message = document.getElementById("settingsMessage");

        // 檢查輸入資料
        if (tempInput.value === "" ||
            humiInput.value === "" ||
            !tempInput.checkValidity() ||
            !humiInput.checkValidity()) {

            message.textContent = "請輸入有效的警示門檻";
            return;
        }

        const newTemp = Number(tempInput.value);
        const newHumi = Number(humiInput.value);

        // MQTT 即時模式
        if (mqttClient && mqttClient.connected) {

            pendingSettings = {
                tempLimit: newTemp,
                humiLimit: newHumi
            };

            message.textContent = "等待裝置確認...";
            message.style.color = "orange";

            clearTimeout(settingsTimer);

            // 發送溫度門檻
            mqttClient.publish(
                baseTopic + "/set/temp",
                String(newTemp)
            );

            // 發送濕度門檻
            mqttClient.publish(
                baseTopic + "/set/humi",
                String(newHumi)
            );

            // 等待裝置回傳，最多8秒
            settingsTimer = setTimeout(function () {

                pendingSettings = null;
                message.textContent = "未收到裝置確認";
                message.style.color = "red";

            }, 8000);

        }

        // MQTT 尚在連線或已斷線
        else if (mqttClient) {

            message.textContent = "MQTT 尚未連線";
            message.style.color = "red";

        }

        // 本機模擬模式
        else {

            tempLimit = newTemp;
            humiLimit = newHumi;

            updateDashboard();

            message.textContent = "模擬設定成功";
            message.style.color = "green";

        }

    });

// 網頁第一次載入
updateDashboard();

// MQTT 伺服器設定
const brokerUrl = "wss://mqttgo.io:8084/mqtt";

const baseTopic = "enviro32/lab-7c4f92b1";

let mqttClient = null;

// MQTT 連線狀態
const mqttStatus = document.getElementById("mqttStatus");
const mqttMessage = document.getElementById("mqttMessage");

// 連線按鈕
document.getElementById("connectMQTT")
    .addEventListener("click", function () {

        if (mqttClient) {
            return;
        }

        mqttStatus.textContent = "連線中...";
        mqttStatus.style.color = "orange";

        mqttClient = mqtt.connect(brokerUrl, {

            clientId: "Enviro32-Web-" +
                Math.random().toString(16).slice(2, 10),

            clean: true,
            connectTimeout: 5000,
            reconnectPeriod: 3000

        });

        // 成功連線
        mqttClient.on("connect", function () {
            clearCharts();
            document.getElementById("dataMode").textContent =
                "資料來源：MQTT 即時監控";

            tempDisplay.textContent = "--°C";
            humiDisplay.textContent = "--%";
            statusDisplay.textContent = "等待裝置資料";

            tempSlider.disabled = true;
            humiSlider.disabled = true;

            document.getElementById("applySettings").disabled = false;

            document.querySelectorAll(".led").forEach(function (led) {
                led.style.backgroundColor = "#cccccc";
            });

            mqttStatus.textContent = "MQTT 已連線";
            mqttStatus.style.color = "green";

            mqttClient.subscribe([
                baseTopic + "/temperature",
                baseTopic + "/humidity",
                baseTopic + "/status",
                baseTopic + "/settings"
            ]);

            console.log("MQTT Connected!");

        });

        // 接收訊息

        mqttClient.on("message", function (topic, message) {

            const data = message.toString().trim();

            mqttMessage.textContent = topic + " : " + data;

            console.log(topic, data);

            // 接收溫度
            if (topic === baseTopic + "/temperature") {

                const value = Number(data);

                if (data !== "" &&
                    Number.isFinite(value) &&
                    value >= 0 && value <= 50) {

                    temperature = value;
                    tempDisplay.textContent = temperature + "°C";
                    addChartData(tempChart, temperature);
                }
            }

            // 接收濕度
            else if (topic === baseTopic + "/humidity") {

                const value = Number(data);

                if (data !== "" &&
                    Number.isFinite(value) &&
                    value >= 0 && value <= 100) {

                    humidity = value;
                    humiDisplay.textContent = humidity + "%";
                    addChartData(humiChart, humidity);
                }
            }

            // 接收環境警示狀態
            else if (topic === baseTopic + "/status") {

                let status = "未知狀態";
                let color = "#cccccc";

                switch (data) {

                    case "Normal":
                        status = "環境正常";
                        color = "#38845b";
                        break;

                    case "High Temp":
                        status = "溫度過高";
                        color = "#ef4444";
                        break;

                    case "High Humi":
                        status = "濕度過高";
                        color = "#d5a415";
                        break;

                    case "Both High":
                        status = "溫溼度皆過高";
                        color = "#a855f7";
                        break;

                    case "Sensor Error":
                        status = "感測器異常";
                        break;
                }

                statusDisplay.textContent = status;
                statusDisplay.style.color = color;

                // 同步更新20顆虛擬 LED
                document.querySelectorAll(".led")
                    .forEach(function (led) {

                        led.style.backgroundColor = color;

                    });
            }

            // 接收 ESP32 設定值

            else if (topic === baseTopic + "/settings") {

                try {

                    const settings = JSON.parse(data);

                    // 檢查設定回傳格式
                    if (!Number.isInteger(settings.tempLimit) ||
                        settings.tempLimit < 0 ||
                        settings.tempLimit > 50 ||
                        !Number.isInteger(settings.humiLimit) ||
                        settings.humiLimit < 0 ||
                        settings.humiLimit > 100) {

                        return;
                    }

                    tempLimit = settings.tempLimit;
                    humiLimit = settings.humiLimit;

                    // 確認兩項設定都已套用
                    if (pendingSettings) {

                        if (tempLimit !== pendingSettings.tempLimit ||
                            humiLimit !== pendingSettings.humiLimit) {

                            return;
                        }

                        clearTimeout(settingsTimer);
                        pendingSettings = null;
                    }

                    // 更新輸入欄位
                    document.getElementById("tempLimit").value =
                        tempLimit;

                    document.getElementById("humiLimit").value =
                        humiLimit;

                    const message =
                        document.getElementById("settingsMessage");

                    message.textContent =
                        "收到裝置設定：" + tempLimit +
                        "°C / " + humiLimit + "%";

                    message.style.color = "green";

                } catch (error) {

                    console.error("設定資料格式錯誤", error);

                }
            }
        }); // 新增這一行，結束 message 事件



        // 重新連線
        mqttClient.on("reconnect", function () {

            mqttStatus.textContent = "重新連線中...";
            mqttStatus.style.color = "orange";

        });

        // 連線關閉
        mqttClient.on("close", function () {
            document.getElementById("dataMode").textContent =
                "MQTT 已斷線，資料可能不是最新";
            mqttStatus.textContent = "MQTT 已中斷";
            mqttStatus.style.color = "red";

        });

        // 連線錯誤
        mqttClient.on("error", function (error) {

            console.error(error);

            mqttStatus.textContent = "MQTT 連線錯誤";
            mqttStatus.style.color = "red";

        });

    });

// 中斷連線按鈕
document.getElementById("disconnectMQTT")
    .addEventListener("click", function () {

        if (mqttClient) {

            mqttClient.end();
            mqttClient = null;

            mqttStatus.textContent = "尚未連線";
            mqttStatus.style.color = "gray";

        }

    });

// 歷史資料保留筆數
const MAX_RECORDS = 30;

// 建立折線圖的函式
function createChart(id, label, color) {

    return new Chart(document.getElementById(id), {

        type: "line",

        data: {
            labels: [],

            datasets: [{
                label: label,
                data: [],
                borderColor: color,
                backgroundColor: color + "20",
                borderWidth: 2,
                fill: true,
                tension: 0.3,
                pointRadius: 3
            }]
        },

        options: {

            responsive: true,
            maintainAspectRatio: false,

            scales: {
                x: {
                    title: {
                        display: true,
                        text: "時間"
                    }
                },
                y: {
                    beginAtZero: false
                }
            }
        }

    });
}

// 建立溫度圖表
const tempChart = createChart(
    "tempChart",
    "溫度 (°C)",
    "#c47c48"
);

// 建立濕度圖表
const humiChart = createChart(
    "humiChart",
    "濕度 (%)",
    "#528fae"
);

// 新增歷史資料
function addChartData(chart, value) {

    const time = new Date().toLocaleTimeString("zh-TW", {
        hour12: false
    });

    chart.data.labels.push(time);
    chart.data.datasets[0].data.push(value);

    // 超過30筆就移除最早的資料
    if (chart.data.labels.length > MAX_RECORDS) {

        chart.data.labels.shift();
        chart.data.datasets[0].data.shift();

    }

    chart.update("none");
}

// 清除兩張圖表
function clearCharts() {

    tempChart.data.labels = [];
    tempChart.data.datasets[0].data = [];

    humiChart.data.labels = [];
    humiChart.data.datasets[0].data = [];

    tempChart.update();
    humiChart.update();

}

// 清除歷史紀錄按鈕
document.getElementById("clearHistory")
    .addEventListener("click", clearCharts);
tempSlider.addEventListener("change", function() {

    if (!mqttClient) {
        addChartData(tempChart, temperature);
    }

});

humiSlider.addEventListener("change", function() {

    if (!mqttClient) {
        addChartData(humiChart, humidity);
    }

});

