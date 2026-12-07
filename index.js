const path = require('node:path');
const axios = require('axios');
const express = require('express');

require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
if (!process.env.HUBSPOT_ACCESS_TOKEN) {
    throw new Error('Set HUBSPOT_ACCESS_TOKEN in the local .env file.');
}

const app = express();
const objectPath = '/crm/v3/objects/2-74382876';
const formTitle = 'Update Custom Object Form | Integrating With HubSpot I Practicum';
const hubspot = axios.create({
    baseURL: 'https://api.hubapi.com',
    headers: { Authorization: 'Bearer ' + process.env.HUBSPOT_ACCESS_TOKEN },
    timeout: 10000
});

app.set('view engine', 'pug');
app.set('views', path.join(__dirname, 'views'));
app.use((req, res, next) => {
    if (!['localhost', '127.0.0.1'].includes(req.hostname)) {
        return res.sendStatus(403);
    }
    if (req.method === 'POST' && req.get('origin') && req.get('origin') !== 'http://' + req.get('host')) {
        return res.sendStatus(403);
    }
    next();
});
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: false, limit: '16kb' }));

app.get('/', async (req, res) => {
    const workshops = [];
    let after;
    try {
        do {
            const { data } = await hubspot.get(objectPath, {
                params: { properties: 'name,topic,duration_minutes', limit: 100, after }
            });
            workshops.push(...data.results.map(record => record.properties));
            after = data.paging?.next?.after;
        } while (after != null);
        res.render('homepage', { workshops });
    } catch (error) {
        console.error('List workshops:', error.response?.status || error.code);
        res.status(502).send('Could not load workshops from HubSpot.');
    }
});

app.get('/update-cobj', (req, res) => {
    res.render('updates', { title: formTitle, values: {} });
});

app.post('/update-cobj', async (req, res) => {
    const fields = ['name', 'topic', 'duration_minutes'];
    const values = {};
    for (const field of fields) {
        values[field] = typeof req.body?.[field] === 'string' ? req.body[field].trim() : '';
    }
    const minutes = Number(values.duration_minutes);
    if (!values.name || !values.topic || !/^\d+$/.test(values.duration_minutes)
        || !Number.isSafeInteger(minutes) || minutes < 1) {
        return res.status(422).render('updates', {
            title: formTitle, values, error: 'Enter a name, a topic and a positive whole number of minutes.'
        });
    }
    try {
        await hubspot.post(objectPath, { properties: values });
    } catch (error) {
        console.error('Create workshop:', error.response?.status || error.code);
        return res.status(502).render('updates', {
            title: formTitle, values, error: 'Could not confirm creation. Check the homepage before trying again.'
        });
    }
    res.redirect(303, '/');
});

const server = app.listen(Number(process.env.PORT ?? 3000), '127.0.0.1', () => {
    console.log('Listening on http://127.0.0.1:' + server.address().port);
});
