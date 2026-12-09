import { AppController } from './app.controller.js';

describe('AppController', () => {
  it('answers the legacy welcome message', () => {
    expect(new AppController().welcome()).toEqual({
      message: 'Welcome to Akhdar-ERP Back-End API 🚀',
    });
  });
});
