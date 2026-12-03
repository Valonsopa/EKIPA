package app.ekipa.api.moderation;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class ModerationWebConfiguration implements WebMvcConfigurer {
    private final SanctionEnforcementInterceptor sanctionEnforcementInterceptor;

    public ModerationWebConfiguration(SanctionEnforcementInterceptor sanctionEnforcementInterceptor) {
        this.sanctionEnforcementInterceptor = sanctionEnforcementInterceptor;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(sanctionEnforcementInterceptor).addPathPatterns("/v1/**");
    }
}
