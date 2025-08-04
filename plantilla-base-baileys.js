const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require("baileys")

async function connectToWhatsApp () {

    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys')

    const sock = makeWASocket({
        // can provide additional config here
        auth: state,
        printQRInTerminal: true
    })

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update
        if(connection === 'close') {
            const shouldReconnect = (lastDisconnect.error)?.output?.statusCode !== DisconnectReason.loggedOut
            console.log('Conexion cerrada ', lastDisconnect.error, ', reconectando ', shouldReconnect)
            // reconnect if not logged out
            if(shouldReconnect) {
                connectToWhatsApp()
            }
        } else if(connection === 'open') {
            console.log('CONEXION ABIERTA!!')
        }
    });

    // to storage creds (session info) when it updates
    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('messages.upsert', async event => {
        for (const m of event.messages) {
            console.log(JSON.stringify(m, undefined, 2))

            const id = m.key.remoteJid;

            if(event.type != 'notify' || m.key.fromMe || id.includes('@g.us') || id.includes('@broadcast')){
                return;
            }

            console.log('respondiendo a', m.key.remoteJid)
            await sock.sendMessage(m.key.remoteJid, { text: 'Hola Mundo' })
        }
    })

}

// run in main file
connectToWhatsApp()