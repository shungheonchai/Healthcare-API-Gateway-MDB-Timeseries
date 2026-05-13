# Contributing to Healthcare Gateway Monitoring System

Thank you for your interest in contributing! This document provides guidelines for contributing to this project.

## 🚀 Getting Started

1. Fork the repository
2. Clone your fork: `git clone <your-fork-url>`
3. Create a feature branch: `git checkout -b feature/your-feature-name`
4. Make your changes
5. Test thoroughly
6. Commit with clear messages
7. Push and create a Pull Request

## 📋 Development Setup

### Prerequisites
- MongoDB Atlas account or local MongoDB 5.0+
- Node.js 18+
- Python 3.9+
- Git

### Local Environment

```bash
# Backend
cd backend
npm install
npm run dev

# Frontend
cd system-monitor
npm install
npm start

# Python (data generation)
cd Tracking
python -m venv venv
source venv/bin/activate  # Mac/Linux: source venv/bin/activate
                          # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

## 🧪 Testing

### Before Submitting PR

1. **Test backend**:
   ```bash
   cd backend
   npm test  # (add tests)
   npm run lint
   ```

2. **Test frontend**:
   ```bash
   cd system-monitor
   npm test  # (add tests)
   npm run lint
   ```

3. **Test data pipeline**:
   ```bash
   cd Tracking
   source venv/bin/activate
   python -m pytest  # (add tests)
   ```

4. **Manual testing**:
   - Generate test data
   - Verify dashboard displays correctly
   - Check all API endpoints
   - Test anomaly detection accuracy

## 📝 Code Style

### TypeScript/JavaScript
- Use ESLint configuration
- 2-space indentation
- Semicolons required
- Prefer `const` over `let`
- Use TypeScript types (avoid `any`)

### Python
- Follow PEP 8
- 4-space indentation
- Type hints for function signatures
- Docstrings for all functions

### React Components
- Use functional components with hooks
- Extract reusable logic to custom hooks
- Keep components small and focused
- Use meaningful variable names

## 🐛 Bug Reports

When reporting bugs, include:

1. **Description**: Clear description of the issue
2. **Steps to Reproduce**: Detailed steps
3. **Expected Behavior**: What should happen
4. **Actual Behavior**: What actually happens
5. **Environment**:
   - OS and version
   - Node.js version
   - Python version
   - MongoDB version
   - Browser (if frontend issue)
6. **Screenshots**: If applicable
7. **Logs**: Relevant error messages

## ✨ Feature Requests

When proposing features:

1. **Use Case**: Describe the problem you're solving
2. **Proposed Solution**: Your suggested approach
3. **Alternatives**: Other approaches considered
4. **Impact**: Who benefits and how

## 🔄 Pull Request Process

### PR Checklist

- [ ] Code follows project style guidelines
- [ ] All tests pass
- [ ] New tests added for new features
- [ ] Documentation updated
- [ ] No merge conflicts
- [ ] Commit messages are clear
- [ ] PR description explains changes

### PR Description Template

```markdown
## Description
Brief description of changes

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Testing
How was this tested?

## Screenshots (if applicable)
Add screenshots for UI changes

## Checklist
- [ ] Code follows style guidelines
- [ ] Tests pass
- [ ] Documentation updated
```

## 🏗️ Architecture Decisions

When making architectural changes:

1. **Discuss first**: Open an issue for discussion
2. **Document**: Update ARCHITECTURE.md
3. **Backward compatibility**: Maintain when possible
4. **Migration guide**: Provide if breaking changes

## 📚 Documentation

Update relevant documentation:

- `README.md` - User-facing changes
- `ARCHITECTURE.md` - System design changes
- `docs/` - Feature-specific guides
- Inline comments - Complex logic
- API docs - Endpoint changes

## 🤝 Code Review

Reviews will check for:

- **Correctness**: Does it work as intended?
- **Performance**: Any performance concerns?
- **Security**: Any vulnerabilities?
- **Maintainability**: Is code readable and maintainable?
- **Testing**: Adequate test coverage?
- **Documentation**: Sufficient documentation?

## 🎯 Areas for Contribution

### High Priority
- [ ] Add unit and integration tests
- [ ] Implement authentication/authorization
- [ ] Add environment variable configuration
- [ ] Improve error handling
- [ ] Add logging infrastructure

### Features
- [ ] Email/Slack notifications for critical anomalies
- [ ] Historical trend charts
- [ ] Export to CSV/PDF
- [ ] Custom alerting rules
- [ ] Multi-tenant support

### Documentation
- [ ] API endpoint examples
- [ ] Video tutorials
- [ ] Architecture diagrams
- [ ] Deployment guides (AWS, GCP, Azure)

### Performance
- [ ] Query optimization
- [ ] Caching strategy
- [ ] Load testing
- [ ] Database indexing improvements

## 🔒 Security

### Reporting Security Issues

**Do NOT open public issues for security vulnerabilities.**

Email security concerns to: [your-security-email@example.com]

Include:
- Description of vulnerability
- Steps to reproduce
- Potential impact
- Suggested fix (if any)

### Security Best Practices

When contributing:
- Never commit credentials or API keys
- Sanitize user inputs
- Use parameterized queries
- Follow OWASP Top 10 guidelines
- Keep dependencies updated

## 📜 License

By contributing, you agree that your contributions will be licensed under the same license as the project.

## ❓ Questions?

- Open a [Discussion](link-to-discussions)
- Check [existing issues](link-to-issues)
- Read [documentation](docs/)

## 🙏 Thank You!

Your contributions make this project better for everyone in the healthcare technology community.

---

**Happy Contributing!** 🚀
