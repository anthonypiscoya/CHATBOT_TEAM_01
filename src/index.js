const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require("baileys");
const userContext = {}
const express = require("express");
const QRCode = require("qrcode");

const app = express();
app.use(express.json());
let sock = null;

const PORT = 3000;

app.get("/", function (req, res) {
    console.log(req.url);
    return res.json({ mensaje: "Saludos desde mi API (Baileys - Whatsapp)" });
});

app.get("/qr", function (req, res) {
    if (lecturaQR) {
        return res.send(`<img src="${lecturaQR}" />`);
    } else {
        return res.send(`Qr no disponible, ¿Ya estás autenticado?`);
    }
});

// recursos api mensajes whatsapp
app.post("/message/text", async (req, res) => {
    const id = req.body.nro_whatsapp;
    const mensaje = req.body.mensaje;
    await sock.sendMessage(id, { text: mensaje });
    return res.status(200).json({ mensaje: "Mensaje enviado" });
});

app.post("/message/image", async (req, res) => {
    const id = req.body.nro_whatsapp;
    const url_imagen = req.body.url_imagen;
    const descripcion = req.body.descripcion;

    await sock.sendMessage(id, { image: { url: url_imagen }, caption: descripcion });
    return res.status(200).json({ mensaje: "Mensaje enviado" });
});

app.listen(3000, () => {
    console.log("Servidor iniciado en: http://127.0.0.1:" + PORT);
});

let lecturaQR = null

// Baileys

async function connectToWhatsApp() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys')
    sock = makeWASocket({
        // can provide additional config here
        auth: state
    });

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update
        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect.error)?.output?.statusCode !== DisconnectReason.loggedOut
            console.log('connection closed due to ', lastDisconnect.error, ', reconnecting ', shouldReconnect)
            // reconnect if not logged out
            if (shouldReconnect) {
                connectToWhatsApp()
            }
        } else if (connection === 'open') {
            console.log('Conexion Abierta!!!')
        }

        if (qr) {
            lecturaQR = await QRCode.toDataURL(qr);
        }
    });

    sock.ev.on('creds.update', saveCreds);


    sock.ev.on('messages.upsert', async event => {
        for (const m of event.messages) {
            console.log(JSON.stringify(m, undefined, 2))

            const id = m.key.remoteJid;

            if (event.type != 'notify' || m.key.fromMe || id.includes('@g.us') || id.includes('@broadcast')) {
                return;
            }

            let mensaje = m.message?.conversation || m.message?.extendedTextMessage?.text;
            mensaje = mensaje + "".toUpperCase()

            // Verificar palabras clave para activar/desactivar el bot
            if (mensaje.includes("BOT_TEAM")) {
                userContext[id] = {
                    menuActual: "main",
                    botActivo: true
                };
                await sock.sendMessage(id, { text: "🤖 *Bot activado* ✅\nEscribe FIN_BOT para desactivarme" });
                enviarMenu(sock, id, "main");
                return;
            }

            if (mensaje.includes("FIN_BOT")) {
                delete userContext[id];
                await sock.sendMessage(id, { text: "🤖 *Bot desactivado* ❌\nEscribe BOT_TEAM para volver a activarme" });
                return;
            }

            // Si el bot no está activo para este usuario, ignorar mensaje
            if (!userContext[id] || !userContext[id].botActivo) {
                return;
            }

            if (!userContext[id].menuActual) {
                userContext[id].menuActual = "main";
                enviarMenu(sock, id, "main");
                return;
            }

            console.log("Mensaje: ", mensaje);
            console.log("LISTA CONTACTOS: ", userContext);

            const menuActual = userContext[id].menuActual;
            const menu = menuData[menuActual];

            const opcionSeleccionada = menu.options[mensaje];
            if (opcionSeleccionada) {
                if (opcionSeleccionada.respuesta) {
                    const tipo = opcionSeleccionada.respuesta.tipo;
                    if (tipo == "text") {
                        await sock.sendMessage(id, { text: opcionSeleccionada.respuesta.msg });
                    }
                    if (tipo == "image") {
                        await sock.sendMessage(id, { image: opcionSeleccionada.respuesta.msg });
                    }
                    if (tipo == "document") {
                        await sock.sendMessage(id, { document: opcionSeleccionada.respuesta.msg });
                    }
                }
                if (opcionSeleccionada.submenu) {
                    userContext[id].menuActual = opcionSeleccionada.submenu;
                    enviarMenu(sock, id, opcionSeleccionada.submenu);
                }
            } else {
                await sock.sendMessage(id, { text: "Opción no válida. Por favor, elige una opción del menú" });
            }

        }
    })
}

// run in main file
connectToWhatsApp();

async function enviarMenu(sock, id, menuKey) {
    const menu = menuData[menuKey];

    const optionText = Object.entries(menu.options)
        .map(([key, option]) => `- 👉 *${key}*: ${option.text}`)
        .join("\n");

    const menuMensaje = `${menu.mensaje}\n${optionText}\n\n> *Indicanos una opción*`;

    sock.sendMessage(id, { text: menuMensaje })
}


const menuData = {
    main: {
        mensaje: "*Menú Principal* 📌\nElige una opción:",
        options: {
            1: {
                text: "VIDEOS 📹",
                submenu: "videos"
            },
            2: {
                text: "CATÁLOGOS 📚",
                submenu: "catalogos"
            },
            3: {
                text: "DESCUENTOS 🏷️",
                submenu: "descuentos"
            }
        }
    },
    videos: {
        mensaje: "*VIDEOS Tutoriales* 📹\nSelecciona el video que necesitas:",
        options: {
            1: {
                text: "COMPRAR DESDE SU OFFIX",
                respuesta: {
                    tipo: "text",
                    msg: "Este es el video de: COMPRAR DESDE SU OFFIX\nhttps://drive.google.com/open?id=1dDPXZR8m20eJLUw4kh91973mKY12zdx8&usp=drive_copy"
                }
            },
            2: {
                text: "HOME MEETING",
                respuesta: {
                    tipo: "text",
                    msg: "Este es el video de: HOME MEETING\nhttps://drive.google.com/open?id=1d-W3utDcscTWiKZpybk4GxN4Nw79kAmI&usp=drive_copy"
                }
            },
            3: {
                text: "CREAR PAGINA FUXION FACEBOOK",
                respuesta: {
                    tipo: "text",
                    msg: "Este es el video de: CREAR PAGINA FUXION FACEBOOK\nhttps://drive.google.com/open?id=1dW_738JG_Ivxi9QGg5IrectJuOOUhyAi&usp=drive_copy"
                }
            },
            4: {
                text: "PROMOCIONAR EN FACEBOOK",
                respuesta: {
                    tipo: "text",
                    msg: "Este es el video de: PROMOCIONAR EN FACEBOOK\nhttps://drive.google.com/open?id=1d_BWt7j3S1UOJS8dgwqbFZ7m1h-sMf4M&usp=drive_copy"
                }
            },
            5: {
                text: "CATALAGO WHATSAPP",
                respuesta: {
                    tipo: "text",
                    msg: "Este es el video de: CATALAGO WHATSAPP\nhttps://drive.google.com/open?id=1dQGeBnqxVGOYYBHdij41xB8EUYnq4xRU&usp=drive_copy"
                }
            },
            6: {
                text: "CREAR COMUNIDAD",
                respuesta: {
                    tipo: "text",
                    msg: "Este es el video de: CREAR COMUNIDAD\nhttps://drive.google.com/open?id=1c_1UQ_DLLcMAnhKfXXinCES8o-EA9VYQ&usp=drive_copy"
                }
            },
            7: {
                text: "REGISTRAR CLIENTES",
                respuesta: {
                    tipo: "text",
                    msg: "Este es el video de: REGISTRAR CLIENTES\nhttps://drive.google.com/open?id=1d-y2ymjaCXmc3iJAJXyjZLGOQRgSzUKi&usp=drive_copy"
                }
            },
            8: {
                text: "COMO AFILIAR",
                respuesta: {
                    tipo: "text",
                    msg: "Este es el video de: COMO AFILIAR\nhttps://drive.google.com/open?id=1d27YNghvnJ5PRiRGYIVF1AYEnnKg5cF5&usp=drive_copy"
                }
            },
            9: {
                text: "PRO1",
                respuesta: {
                    tipo: "text",
                    msg: "Este es el video de: PRO1\nhttps://drive.google.com/open?id=1mHLJ6-ZUGYVP4hMvlzO48MHFDlwb5g8i&usp=drive_copy"
                }
            },
            10: {
                text: "BOTON WSP EN PAGINA FUXION",
                respuesta: {
                    tipo: "text",
                    msg: "Este es el video de: BOTON WSP EN PAGINA FUXION\nhttps://drive.google.com/open?id=1dBPjwNBwatYMT2wmieb2O-yJmWUJhR7p&usp=drive_copy"
                }
            },
            11: {
                text: "KIT DE AFILIACION",
                respuesta: {
                    tipo: "text",
                    msg: "Este es el video de: KIT DE AFILIACION\nhttps://drive.google.com/open?id=1dcK6Mmri0f6ecwRA1aMoLIA7VdlmYtxd&usp=drive_copy"
                }
            },
            12: {
                text: "LINKTREE",
                respuesta: {
                    tipo: "text",
                    msg: "Este es el video de: LINKTREE\nhttps://drive.google.com/open?id=1dgNKGg9eLLtmTMb0XyJKmr4nuDJ0IDA1&usp=drive_copy"
                }
            },
            13: {
                text: "ELIMINAR AUTOENVIOS",
                respuesta: {
                    tipo: "text",
                    msg: "Este es el video de: ELIMINAR AUTOENVIOS\nhttps://drive.google.com/open?id=1dKVAi1SsQs7KP6s9O-vYaTQdlp4lMvAL&usp=drive_copy"
                }
            },
            14: {
                text: "COPIA DE SEGURIDAD",
                respuesta: {
                    tipo: "text",
                    msg: "Este es el video de: COPIA DE SEGURIDAD\nhttps://drive.google.com/open?id=1dT08wVoVIytrk8aIpN-yUSwTvmU4MMUg&usp=drive_copy"
                }
            },
            15: {
                text: "CÓMO VER EL ESTADO DE MI PEDIDO EN CP",
                respuesta: {
                    tipo: "text",
                    msg: "Este es el video de: CÓMO VER EL ESTADO DE MI PEDIDO EN CP\nhttps://drive.google.com/open?id=1cp_md8WBbVE5stR5uOCwG3rXf8jZRvsS&usp=drive_copy"
                }
            },
            16: {
                text: "ESTADO DE TU PEDIDO EN OFFIX DE SOCIA",
                respuesta: {
                    tipo: "text",
                    msg: "Este es el video de: ESTADO DE TU PEDIDO EN OFFIX DE SOCIA\nhttps://drive.google.com/open?id=1cofazmV1VnCyqLUgZ_bv1vVwhPnl4aKi&usp=drive_copy"
                }
            },
            17: {
                text: "CREA ACCESO DIRECTO CARPETA FUXION",
                respuesta: {
                    tipo: "text",
                    msg: "Este es el video de: CREA ACCESO DIRECTO CARPETA FUXION\nhttps://drive.google.com/open?id=1cuOjAigcMQGKzg1WC1CkvaA7QfMcFlXo&usp=drive_copy"
                }
            },
            18: {
                text: "Volver al Menú Principal 🔙",
                submenu: "main"
            }
        }
    },
    catalogos: {
        mensaje: "*CATÁLOGOS Disponibles* 📚\nSelecciona un catálogo:",
        options: {
            1: {
                text: "CATALOGO PERU",
                respuesta: {
                    tipo: "document",
                    msg: { url: "https://fuxionstorage.blob.core.windows.net/vhdfuxionoffix/newOffix/resources/PE/Cat%C3%A1logo%20Virtual%20de%20Productos%20-%20Per%C3%BA%20250722_PE_22072025_172851.pdf" }
                }
            },
            2: {
                text: "CATALOGO COLOMBIA",
                respuesta: {
                    tipo: "document",
                    msg: { url: "https://fuxionstorage.blob.core.windows.net/vhdfuxionoffix/newOffix/resources/CO/Cat%C3%A1logo%20Virtual%20de%20Productos%20-%20Colombia%20250709_CO_10072025_052830.pdf" }
                }
            },
            3: {
                text: "CATALOGO VENEZUELA",
                respuesta: {
                    tipo: "document",
                    msg: { url: "https://fuxionstorage.blob.core.windows.net/vhdfuxionoffix/newOffix/resources/VE/Cat%C3%A1logo%20de%20Productos%20-%20Venezuela%202017_VE_25022019_172708.pdf" }
                }
            },
            4: {
                text: "CATALOGO HONDURAS",
                respuesta: {
                    tipo: "document",
                    fileName: "CATALOGO HONDURAS",
                    msg: { url: "https://fuxionstorage.blob.core.windows.net/vhdfuxionoffix/newOffix/resources/HN/Cat%C3%A1logo%20Virtual%20de%20Productos%20-%20Honduras%20250325_HN_20052025_181037.pdf" }
                }
            },
            5: {
                text: "Volver al Menú Principal 🔙",
                submenu: "main"
            }
        }
    },
    descuentos: {
        mensaje: "*DESCUENTOS Disponibles* 🏷️\nSelecciona un descuento:",
        options: {
            1: {
                text: "PERU",
                respuesta: {
                    tipo: "text",
                    msg: "Este es el docuemnto: REALIZA EL DESCUENTO: \nhttps://docs.google.com/spreadsheets/d/1PjVk9Prubu2ay_N3UVCKgV66mkyCR9cO/edit?usp=drive_link&ouid=109601085851996594329&rtpof=true&sd=true"
                }
            },
            2: {
                text: "COLOMBIA",
                respuesta: {
                    tipo: "text",
                    msg: "No diponible"
                }
            },
            3: {
                text: "ARGENTINA",
                respuesta: {
                    tipo: "text",
                    msg: "No diponible"
                }
            },
            4: {
                text: "BOLIVIA",
                respuesta: {
                    tipo: "text",
                    msg: "No diponible"
                }
            },
            5: {
                text: "CHILE",
                respuesta: {
                    tipo: "text",
                    msg: "No diponible"
                }
            },
            6: {
                text: "Volver al Menú Principal 🔙",
                submenu: "main"
            }
        }
    }
}