import { Composer } from 'grammy';
import { commandController } from './controllers/command.controller';
import { chatController } from './controllers/chat.controller';
import { photoController } from './controllers/photo.controller';
import { audioController } from './controllers/audio.controller';
import { telegramDocumentController } from './controllers/document.controller';
import { callbackController } from './controllers/callback.controller';
import { groupWelcomeController } from './controllers/group-welcome.controller';

export const telegramRouter = new Composer();

// 1. Rute Perintah Bot
telegramRouter.command('start', (ctx) => commandController.handleStart(ctx));
telegramRouter.command('help', (ctx) => commandController.handleHelp(ctx));
telegramRouter.command('status', (ctx) => commandController.handleStatus(ctx));
telegramRouter.command('otp', (ctx) => commandController.handleOtp(ctx));

// 2. Rute Pesan Masuk (Teks, Foto Nota, dan Rekaman Suara / Audio)
telegramRouter.on('message:text', (ctx) => chatController.handleTextMessage(ctx));
telegramRouter.on('edited_message:text', (ctx) => chatController.handleEditedTextMessage(ctx));
telegramRouter.on('message:photo', (ctx) => photoController.handlePhotoMessage(ctx));
telegramRouter.on('message:voice', (ctx) => audioController.handleVoiceMessage(ctx));
telegramRouter.on('message:audio', (ctx) => audioController.handleAudioFileMessage(ctx));
telegramRouter.on('message:document', (ctx) => telegramDocumentController.handleDocumentMessage(ctx));

// 3. Rute Interaksi Tombol & Sapaan Member Baru Grup
telegramRouter.on('callback_query:data', (ctx) => callbackController.handleCallbackQuery(ctx));
telegramRouter.on('message:new_chat_members', (ctx) => groupWelcomeController.handleNewChatMembers(ctx));
