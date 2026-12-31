import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractNewParticipantRecords } from '../src/whatsapp/events/group-welcome.handler';
import { filterMembersByWelcomeCooldown } from '../src/common/group-welcome.client';

describe('WhatsApp Group Welcome Participant Extraction & Cooldown', () => {
  it('filters out the bot own JID and extracts clean participant mention tokens', () => {
    const botJid = '6281522849183@s.whatsapp.net';
    const records = extractNewParticipantRecords(
      [
        botJid,
        '6281234567890@s.whatsapp.net',
        { id: '628999999@s.whatsapp.net', notify: 'Raka' },
      ],
      (jid) => jid === botJid
    );

    assert.equal(records.length, 2);
    assert.equal(records[0].id, '6281234567890@s.whatsapp.net');
    assert.equal(records[0].mentionToken, '@6281234567890');
    assert.equal(records[1].name, 'Raka');
    assert.equal(records[1].mentionToken, '@628999999');
  });

  it('prevents welcoming the same member twice within the 60-minute cooldown window', async () => {
    const groupId = `test-group-${Date.now()}@g.us`;
    const member = { id: '628111222333@s.whatsapp.net', name: 'Sinta' };

    const firstPass = await filterMembersByWelcomeCooldown('whatsapp', 'owner_test', groupId, [member]);
    assert.equal(firstPass.length, 1);

    const secondPass = await filterMembersByWelcomeCooldown('whatsapp', 'owner_test', groupId, [member]);
    assert.equal(secondPass.length, 0);
  });
});
